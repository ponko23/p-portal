let writeQueue = Promise.resolve();

/**
 * 同一ページ内のデータ更新を直列化し、読み書きの競合を防ぎます。
 *
 * @template T
 * @param {() => Promise<T>} operation
 * @returns {Promise<T>}
 */
export async function withOPFSWriteLock(operation) {
  const previous = writeQueue;
  let release = () => {};
  writeQueue = new Promise((resolve) => {
    release = () => resolve();
  });
  await previous;

  try {
    return await operation();
  } finally {
    release();
  }
}

/**
 * OPFSのルートディレクトリを取得します。
 *
 * @returns {Promise<FileSystemDirectoryHandle>}
 */
async function getRootDirectory() {
  if (!navigator.storage?.getDirectory) {
    throw new Error("このブラウザーではOPFSを利用できません。HTTPSまたはlocalhostで開いてください。");
  }

  return navigator.storage.getDirectory();
}

/**
 * OPFSからテキストファイルを読み込みます。ファイルがない場合はnullを返します。
 *
 * @param {string} fileName
 * @returns {Promise<string | null>}
 */
export async function readOPFSTextFile(fileName) {
  const root = await getRootDirectory();
  /** @type {FileSystemFileHandle} */
  let handle;

  try {
    handle = await root.getFileHandle(fileName);
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") {
      return null;
    }

    throw error;
  }

  const file = await handle.getFile();
  return file.text();
}

/**
 * JSONファイルをOPFSに保存します。
 *
 * @param {string} fileName
 * @param {string} contents
 * @returns {Promise<void>}
 */
export async function writeOPFSTextFile(fileName, contents) {
  const root = await getRootDirectory();
  const handle = await root.getFileHandle(fileName, { create: true });
  const writable = await handle.createWritable();
  await writable.write(contents);
  await writable.close();
}
