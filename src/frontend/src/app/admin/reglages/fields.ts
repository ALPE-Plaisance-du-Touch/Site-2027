import type { SiteSettings } from '@/lib/api-types';
import { FIGURES } from '../actions/figures';

/** The functions that may have an address of the association, as the API allows them. */
export const ROLE_FUNCTIONS = [
  'PRESIDENT',
  'VICE_PRESIDENT_HIGH',
  'VICE_PRESIDENT_MIDDLE',
  'VICE_PRESIDENT_PRIMARY',
  'TREASURER',
  'DEPUTY_TREASURER',
  'SECRETARY',
  'DEPUTY_SECRETARY',
  'WEBMASTER',
  'COMMUNICATION',
  'TECHNICAL_COMMISSION',
  'MENU_COMMISSION',
] as const;

type FigureField = `figure${(typeof FIGURES)[number]}${'Value' | 'Label' | 'SubLabel'}`;

export type SettingsField =
  | 'contactEmail'
  | 'facebookUrl'
  | 'instagramUrl'
  | 'linkedinUrl'
  | 'helloAssoOrganization'
  | 'membersChannelUrl'
  | `role${(typeof ROLE_FUNCTIONS)[number]}`
  | FigureField;

export interface SettingsFormState {
  values: Record<SettingsField, string>;
  errors: Partial<Record<SettingsField | 'form', string>>;
}

export function formValuesOf(settings: SiteSettings): SettingsFormState['values'] {
  return {
    contactEmail: settings.contactEmail ?? '',
    facebookUrl: settings.facebookUrl ?? '',
    instagramUrl: settings.instagramUrl ?? '',
    linkedinUrl: settings.linkedinUrl ?? '',
    helloAssoOrganization: settings.helloAssoOrganization ?? '',
    membersChannelUrl: settings.membersChannelUrl ?? '',
    ...(Object.fromEntries(ROLE_FUNCTIONS.map((held) => [`role${held}`, settings.roleEmails[held] ?? ''])) as Record<
      `role${(typeof ROLE_FUNCTIONS)[number]}`,
      string
    >),
    ...(Object.fromEntries(
      FIGURES.flatMap((n) => {
        const figure = settings.keyFigures[n - 1];
        return [
          [`figure${n}Value`, figure?.value ?? ''],
          [`figure${n}Label`, figure?.label ?? ''],
          [`figure${n}SubLabel`, figure?.subLabel ?? ''],
        ];
      }),
    ) as Record<FigureField, string>),
  };
}
