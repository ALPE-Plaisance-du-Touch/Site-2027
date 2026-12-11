'use client';

import type { ReactNode } from 'react';
import { CheckboxGroup } from '@/components/admin/CheckboxGroup';
import { CONTENT_FORM_ID, ContentForm } from '@/components/admin/editor/ContentForm';
import { ContentEditor } from '@/components/admin/editor/ContentEditor';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import type { Media } from '@/lib/api-types';
import type { RichContent } from '@/lib/rich-content';
import type { NewsField, NewsFormState } from './actions';

interface NewsFormProps {
  action: (previous: NewsFormState | null, form: FormData) => Promise<NewsFormState>;
  initial: NewsFormState['values'];
  body: RichContent;
  markdown: string | null;
  library: Media[];
  images: [string, string][];
  categories: [string, string][];
  schools: [string, string][];
  autosave: boolean;
  submitLabel: string;
  publication?: ReactNode;
}

const listOf = (text: string) => (text ? text.split(',') : []);

export function NewsForm(props: NewsFormProps) {
  return (
    <ContentForm<NewsField>
      action={props.action}
      initial={props.initial}
      autosave={props.autosave}
      submitLabel={props.submitLabel}
      publication={props.publication}
      main={({ values, errors }, onChange) => (
        <>
          <Input label="Titre" name="title" defaultValue={values.title} error={errors.title} maxLength={200} autoComplete="off" required />
          <Textarea
            label="Chapeau"
            name="lead"
            hint="Une ou deux phrases sous le titre, reprises sur sa carte."
            defaultValue={values.lead}
            error={errors.lead}
            maxLength={500}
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
            label="Adresse de l’actualité"
            name="slug"
            form={CONTENT_FORM_ID}
            hint="La fin de son adresse. Laissez vide pour la déduire du titre."
            defaultValue={values.slug}
            error={errors.slug}
            maxLength={120}
            autoComplete="off"
            optional
          />
          <Select
            key={`cover-${values.coverImageId}`}
            label="Image à la une"
            name="coverImageId"
            form={CONTENT_FORM_ID}
            placeholder="Aucune"
            hint="En haut de l’actualité et sur sa carte."
            options={props.images}
            defaultValue={values.coverImageId}
            error={errors.coverImageId}
            optional
          />
          <CheckboxGroup
            legend="Catégories"
            hint="Les actions dont elle parle."
            name="actionIds"
            form={CONTENT_FORM_ID}
            options={props.categories}
            checked={listOf(values.actionIds)}
            error={errors.actionIds}
          />
          <CheckboxGroup
            legend="Établissements concernés"
            name="schoolIds"
            form={CONTENT_FORM_ID}
            options={props.schools}
            checked={listOf(values.schoolIds)}
            error={errors.schoolIds}
          />
        </>
      )}
    />
  );
}
