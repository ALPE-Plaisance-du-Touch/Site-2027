import {
  faFile,
  faFileAudio,
  faFileExcel,
  faFilePdf,
  faFilePowerpoint,
  faFileWord,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons';

/**
 * How each document and recording of the library is named and drawn, by the type the API serves
 * it under (src/backend/src/content/formats.ts).
 */
const OFFICE = 'application/vnd.openxmlformats-officedocument';
const OPEN_DOCUMENT = 'application/vnd.oasis.opendocument';

const FORMATS = new Map<string, { name: string; icon: IconDefinition }>([
  ['application/pdf', { name: 'PDF', icon: faFilePdf }],
  [`${OFFICE}.wordprocessingml.document`, { name: 'Word', icon: faFileWord }],
  [`${OFFICE}.spreadsheetml.sheet`, { name: 'Excel', icon: faFileExcel }],
  [`${OFFICE}.presentationml.presentation`, { name: 'PowerPoint', icon: faFilePowerpoint }],
  [`${OPEN_DOCUMENT}.text`, { name: 'texte OpenDocument', icon: faFileWord }],
  [`${OPEN_DOCUMENT}.spreadsheet`, { name: 'classeur OpenDocument', icon: faFileExcel }],
  [`${OPEN_DOCUMENT}.presentation`, { name: 'présentation OpenDocument', icon: faFilePowerpoint }],
  ['audio/mpeg', { name: 'MP3', icon: faFileAudio }],
  ['audio/mp4', { name: 'M4A', icon: faFileAudio }],
  ['audio/ogg', { name: 'Ogg', icon: faFileAudio }],
  ['audio/wav', { name: 'WAV', icon: faFileAudio }],
]);

export const formatName = (contentType: string) => FORMATS.get(contentType)?.name ?? 'fichier';
export const formatIcon = (contentType: string | undefined) => FORMATS.get(contentType ?? '')?.icon ?? faFile;
