'use client';

import { useActionState } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import { FUNCTIONS, labelOf } from '@/lib/labels';
import { FIGURES } from '../actions/figures';
import type { SettingsField, SettingsFormState } from './fields';
import { ROLE_FUNCTIONS } from './fields';

interface SettingsFormProps {
  action: (previous: SettingsFormState | null, form: FormData) => Promise<SettingsFormState>;
  initial: SettingsFormState['values'];
}

const SECTION = 'm-0 flex min-w-0 flex-col gap-5 border-0 p-0';
const LEGEND = 'mb-5 p-0 font-heading text-lg font-bold text-strong';

export function SettingsForm({ action, initial }: SettingsFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  const field = (name: SettingsField) => ({
    name,
    defaultValue: values[name],
    error: errors[name],
    autoComplete: 'off',
  });

  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-8">
      <fieldset className={SECTION}>
        <legend className={LEGEND}>Contact</legend>
        <Fields>
          <Input
            label="Adresse de contact générale"
            type="email"
            hint="Reçoit les messages sur l’association, l’adhésion et les établissements, et une copie des messages sur une action. Elle n’est pas affichée sur le site."
            {...field('contactEmail')}
            maxLength={254}
            optional
          />
        </Fields>
      </fieldset>

      <fieldset className={SECTION}>
        <legend className={LEGEND}>Adresses de fonction</legend>
        <p className="m-0 text-sm text-muted">
          L’adresse de l’association pour chaque fonction, valable d’une année sur l’autre. La page
          «&nbsp;L’équipe&nbsp;» l’affiche quand le mandat n’en a pas une à lui.
        </p>
        <Fields>
          {ROLE_FUNCTIONS.map((held) => (
            <Input
              key={held}
              label={labelOf(FUNCTIONS, held)}
              type="email"
              {...field(`role${held}`)}
              maxLength={254}
              optional
            />
          ))}
        </Fields>
      </fieldset>

      <fieldset className={SECTION}>
        <legend className={LEGEND}>Chiffres clés de l’association</legend>
        <p className="m-0 text-sm text-muted">
          Quatre au plus, affichés en bandeau sur la page d’accueil. Laissez une ligne vide pour ne
          pas l’afficher.
        </p>
        <div className="grid gap-5 @fields-3:grid-cols-2">
          {FIGURES.map((n) => (
            <fieldset key={n} className={`${SECTION} rounded-md border border-line-subtle p-4`}>
              <legend className="px-1 text-sm font-bold text-strong">Chiffre {n}</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Valeur" hint="Exemple&nbsp;: 650" {...field(`figure${n}Value`)} maxLength={20} optional />
                <Input
                  label="Libellé"
                  hint="Exemple&nbsp;: familles adhérentes"
                  {...field(`figure${n}Label`)}
                  maxLength={60}
                  optional
                />
              </div>
              <Input
                label="Sous-libellé"
                hint="Exemple&nbsp;: en 2025-2026"
                {...field(`figure${n}SubLabel`)}
                maxLength={80}
                optional
              />
            </fieldset>
          ))}
        </div>
      </fieldset>

      <fieldset className={SECTION}>
        <legend className={LEGEND}>Réseaux sociaux et HelloAsso</legend>
        <Fields>
          <Input label="Page Facebook" type="url" {...field('facebookUrl')} maxLength={300} optional />
          <Input label="Compte Instagram" type="url" {...field('instagramUrl')} maxLength={300} optional />
          <Input label="Page LinkedIn" type="url" {...field('linkedinUrl')} maxLength={300} optional />
          <Input
            label="Association sur HelloAsso"
            hint="L’adresse de sa page sur HelloAsso, ou son nom tel qu’il y apparaît. Exemple&nbsp;: alpe-plaisance"
            {...field('helloAssoOrganization')}
            maxLength={300}
            optional
          />
          <Input
            label="Groupe WhatsApp des adhérents"
            type="url"
            hint="Le lien d’invitation, montré dans «&nbsp;Ma famille&nbsp;» aux familles adhérentes seulement."
            {...field('membersChannelUrl')}
            maxLength={300}
            optional
          />
        </Fields>
      </fieldset>

      {errors.form ? <Callout tone="danger" title={errors.form} /> : null}
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer les réglages
      </Button>
    </form>
  );
}
