import {
  pick,
  isErrorWithCode,
  errorCodes,
  keepLocalCopy,
  saveDocuments,
} from '@react-native-documents/picker';
import RNFS from 'react-native-fs';
import { request, requestId, type Attachment, type Message } from './api';

export function cancelled(error: unknown) {
  return isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED;
}
export async function chooseFile(): Promise<Attachment> {
  const [file] = await pick();
  const name = file.name ?? '';
  const binary = /\.(png|jpe?g|webp|pdf|docx|pptx|xlsx)$/i.test(name);
  if (!binary && !/\.(md|txt|csv|tsv|log|json)$/i.test(name)) {
    throw new Error('请选择文本、表格、PDF、Office 文档或图片。');
  }
  const limit = binary ? 3145728 : 64000;
  const tooBig = binary
    ? '请选择 3 MB 以内的附件。'
    : '请选择 64 KB 以内的 UTF-8 文本文件。';
  if (file.size && file.size > limit) throw new Error(tooBig);
  const [local] = await keepLocalCopy({
    files: [{ uri: file.uri, fileName: requestId() }],
    destination: 'cachesDirectory',
  });
  if (local.status !== 'success') throw new Error('无法读取附件');
  const path = decodeURIComponent(local.localUri.replace(/^file:\/\//, ''));
  try {
    if (Number((await RNFS.stat(path)).size) > limit) throw new Error(tooBig);
    return { name, data: await RNFS.readFile(path, 'base64') };
  } finally {
    await RNFS.unlink(path).catch(() => {});
  }
}
export async function fileData(
  token: string,
  message: Pick<Message, 'fileId'>,
  controller?: AbortController,
) {
  if (!message.fileId) throw new Error('未找到文件');
  const { data } = await request<{ data: string }>(
    '/file?id=' + encodeURIComponent(message.fileId!),
    token,
    undefined,
    controller,
  );
  return data;
}
export async function saveFile(
  token: string,
  message: Message,
  existing?: string,
) {
  const data = existing ?? (await fileData(token, message));
  const dir = RNFS.CachesDirectoryPath + '/' + requestId();
  // eslint-disable-next-line no-control-regex -- Remote filenames cannot contain ASCII controls.
  const name = message.name!.replace(/[/\\:\x00-\x1f]/g, '_');
  if (!name || name === '.' || name === '..') throw new Error('文件名无效');
  await RNFS.mkdir(dir);
  try {
    await RNFS.writeFile(dir + '/' + name, data, 'base64');
    const [result] = await saveDocuments({
      sourceUris: ['file://' + dir + '/' + encodeURIComponent(name)],
      fileName: name,
      mimeType: message.mime,
      copy: true,
    });
    if (result.error) throw new Error('保存文件失败');
  } finally {
    await RNFS.unlink(dir).catch(() => {});
  }
}
