import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { newId } from '@/core/domain/ids';
import { supabase } from '@/core/supabase';

const MAX_EDGE = 1600;

async function compressImage(uri: string) {
  try {
    const context = ImageManipulator.manipulate(uri);
    context.resize({ width: MAX_EDGE });
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.82,
    });
    return { uri: saved.uri, mimeType: 'image/jpeg', extension: 'jpg' };
  } catch {
    return { uri, mimeType: 'image/jpeg', extension: 'jpg' };
  }
}

export async function pickAndUploadNoteImage(userId: string): Promise<string | null> {
  if (!supabase) throw new Error('尚未配置 Supabase，无法上传图片。');

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
  });
  if (result.canceled || result.assets.length === 0) return null;

  const asset = result.assets[0];
  const compressed = await compressImage(asset.uri);
  const response = await fetch(compressed.uri);
  const blob = await response.blob();
  const path = `${userId}/${newId()}.${compressed.extension}`;

  const { error } = await supabase.storage
    .from('note-images')
    .upload(path, blob, { contentType: compressed.mimeType, upsert: false });
  if (error) throw new Error(`图片上传失败：${error.message}`);

  const { data, error: urlError } = await supabase.storage
    .from('note-images')
    .createSignedUrl(path, 60 * 60 * 24 * 365);
  if (urlError || !data?.signedUrl) {
    throw new Error(`生成图片地址失败：${urlError?.message ?? '未知错误'}`);
  }
  return data.signedUrl;
}
