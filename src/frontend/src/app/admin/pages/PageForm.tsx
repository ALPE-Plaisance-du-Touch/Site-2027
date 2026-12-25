'use client';

import type { ReactNode } from 'react';
import { CONTENT_FORM_ID, ContentForm } from '@/components/admin/editor/ContentForm';
import { ContentEditor } from '@/components/admin/editor/ContentEditor';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import type { Media } from '@/lib/api-types';
import type { RichContent } from '@/lib/rich-content';
import type { PageField, PageFormState } from './actions';

interface PageFormProps {
  action: (previous: PageFormState | null, form: FormData) => Promise<PageFormState>;
  initial: PageFormState['values'];
  body: RichContent;
  markdown: string | null;
  library: Media[];
  parents: [string, string][];
  images: [string, string][];
  autosave: boolean;
  submitLabel: string;
  publication?: ReactNode;
}

export function PageForm(props: PageFormProps) {
  return (
    <ContentForm<PageField>
      action={props.action}
      initial={props.initial}
      autosave={props.autosave}
      submitLabel={props.submitLabel}
      publication={props.publication}
      main={({ values, errors }, onChange) => (
        <>
          <Input label="Titre" name="title" defaultValue={values.title} error={errors.title} maxLength={160} autoComplete="off" required />
          <Textarea
            label="Chapeau"
            name="lead"
            hint="Une ou deux phrases sous le titre, qui disent ce que la page contient."
            defaultValue={values.lead}
            error={errors.lead}
            maxLength={600}
            optional
          />
          <ContentEditor
            label="Contenu"
            initial={props.body}
            markdown={props.markdown}
            markdownValue={values.bodyMarkdown || undefined}
            library={props.library}
            error={errors.body}
            onChange={onChange}
          />
        </>
      )}
      settings={({ values, errors }) => (
        <>
          <Input
            label="Adresse de la page"
            name="slug"
            form={CONTENT_FORM_ID}
            hint="La fin de son adresse. Laissez vide pour la déduire du titre. La changer casse les liens déjà partagés."
            defaultValue={values.slug}
            error={errors.slug}
            maxLength={120}
            autoComplete="off"
            optional
          />
          <Select
            key={`parent-${values.parentId}`}
            label="Page parente"
            name="parentId"
            form={CONTENT_FORM_ID}
            placeholder="Aucune&nbsp;: page principale"
            options={props.parents}
            defaultValue={values.parentId}
            error={errors.parentId}
            optional
          />
          <Textarea
            label="Description pour les moteurs de recherche"
            name="seoDescription"
            form={CONTENT_FORM_ID}
            hint="Affichée sous le titre dans les résultats de recherche et les partages. 160 caractères environ."
            defaultValue={values.seoDescription}
            error={errors.seoDescription}
            maxLength={300}
            optional
          />
          <Select
            key={`share-${values.shareImageId}`}
            label="Image de partage"
            name="shareImageId"
            form={CONTENT_FORM_ID}
            placeholder="Aucune"
            hint="Montrée quand la page est partagée. Une image s’ajoute d’abord dans la médiathèque."
            options={props.images}
            defaultValue={values.shareImageId}
            error={errors.shareImageId}
            optional
          />
        </>
      )}
    />
  );
}
