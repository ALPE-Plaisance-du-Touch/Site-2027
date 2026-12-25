'use client';

import type { ReactNode } from 'react';
import { CONTENT_FORM_ID, ContentForm } from '@/components/admin/editor/ContentForm';
import { ContentEditor } from '@/components/admin/editor/ContentEditor';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import type { Media } from '@/lib/api-types';
import type { RichContent } from '@/lib/rich-content';
import type { ActionField, ActionFormState } from './actions';
import { FIGURES } from './figures';

interface ActionFormProps {
  action: (previous: ActionFormState | null, form: FormData) => Promise<ActionFormState>;
  initial: ActionFormState['values'];
  body: RichContent;
  markdown: string | null;
  library: Media[];
  images: [string, string][];
  autosave: boolean;
  submitLabel: string;
  publication?: ReactNode;
}

const SECTION = 'm-0 flex min-w-0 flex-col gap-4 border-0 p-0';
const LEGEND = 'mb-4 p-0 font-heading text-lg font-bold text-strong';

export function ActionForm(props: ActionFormProps) {
  return (
    <ContentForm<ActionField>
      action={props.action}
      initial={props.initial}
      autosave={props.autosave}
      submitLabel={props.submitLabel}
      publication={props.publication}
      main={({ values, errors }, onChange) => (
        <>
          <Input label="Nom" name="name" defaultValue={values.name} error={errors.name} maxLength={120} autoComplete="off" required />
          <Textarea
            label="Résumé"
            name="summary"
            hint="Une phrase, pour sa carte sur la page d’accueil et dans la liste des actions."
            defaultValue={values.summary}
            error={errors.summary}
            maxLength={300}
            rows={2}
            required
          />
          <ContentEditor
            label="Page de l’action"
            initial={props.body}
            markdown={props.markdown}
            markdownValue={values.bodyMarkdown || undefined}
            library={props.library}
            error={errors.body}
            onChange={onChange}
          />
          <fieldset className={SECTION}>
            <legend className={LEGEND}>Chiffres clés</legend>
            <p className="m-0 text-sm text-muted">
              Quatre au plus, affichés en bandeau sur sa page. Laissez une ligne vide pour ne pas
              l’afficher.
            </p>
            {FIGURES.map((n) => (
              <fieldset key={n} className={`${SECTION} rounded-md border border-line-subtle p-4`}>
                <legend className="px-1 text-sm font-bold text-strong">Chiffre {n}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Valeur"
                    name={`figure${n}Value`}
                    hint="Exemple&nbsp;: 1 200"
                    defaultValue={values[`figure${n}Value`]}
                    error={errors[`figure${n}Value`]}
                    maxLength={20}
                    autoComplete="off"
                    optional
                  />
                  <Input
                    label="Libellé"
                    name={`figure${n}Label`}
                    hint="Exemple&nbsp;: articles vendus"
                    defaultValue={values[`figure${n}Label`]}
                    error={errors[`figure${n}Label`]}
                    maxLength={60}
                    autoComplete="off"
                    optional
                  />
                </div>
                <Input
                  label="Sous-libellé"
                  name={`figure${n}SubLabel`}
                  hint="Exemple&nbsp;: à la dernière édition"
                  defaultValue={values[`figure${n}SubLabel`]}
                  error={errors[`figure${n}SubLabel`]}
                  maxLength={80}
                  autoComplete="off"
                  optional
                />
              </fieldset>
            ))}
          </fieldset>
        </>
      )}
      settings={({ values, errors }) => (
        <>
          <Input
            label="Adresse de la page"
            name="slug"
            form={CONTENT_FORM_ID}
            hint="La fin de son adresse. Laissez vide pour la déduire du nom. La changer casse les liens déjà partagés."
            defaultValue={values.slug}
            error={errors.slug}
            maxLength={120}
            autoComplete="off"
            optional
          />
          <Select
            key={`image-${values.imageId}`}
            label="Image"
            name="imageId"
            form={CONTENT_FORM_ID}
            placeholder="Aucune"
            hint="Pour sa carte et le haut de sa page. Une image s’ajoute d’abord dans la médiathèque."
            options={props.images}
            defaultValue={values.imageId}
            error={errors.imageId}
            optional
          />
          <Textarea
            label="Adresses de contact"
            name="contactEmails"
            form={CONTENT_FORM_ID}
            hint="Les messages du formulaire de contact pour cette action y seront envoyés. Séparez-les par des points-virgules."
            defaultValue={values.contactEmails}
            error={errors.contactEmails}
            rows={2}
            optional
          />
        </>
      )}
    />
  );
}
