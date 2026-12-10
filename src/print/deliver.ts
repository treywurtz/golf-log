import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** On the phone: save the PDF and open the share sheet (Save to Files, Print, Messages, AirDrop…). */
export async function deliver(data: Uint8Array, name: string) {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  await f.write(data);
  await Sharing.shareAsync(f.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: name });
}
