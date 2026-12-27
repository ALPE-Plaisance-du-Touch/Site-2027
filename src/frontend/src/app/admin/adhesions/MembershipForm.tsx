'use client';

import { useActionState } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { MEMBERSHIP_STATUSES, PAYMENT_MEANS } from '@/lib/labels';
import {
  MAX_COMMENT_LENGTH,
  MAX_EMAIL_LENGTH,
  MAX_TEXT_LENGTH,
  type MembershipFormState,
  type NewMembershipFormState,
} from './fields';

type Action<State> = (previous: State | null, form: FormData) => Promise<State>;

function FormError({ message }: { message: string | undefined }) {
  return message ? (
    <div role="alert">
      <Callout tone="danger" title={message} />
    </div>
  ) : null;
}

export function NewMembershipForm({
  action,
  initial,
}: {
  action: Action<NewMembershipFormState>;
  initial: NewMembershipFormState['values'];
}) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <FormError message={errors.form} />
      <input type="hidden" name="familyId" value={values.familyId} />
      <input type="hidden" name="firstYear" value={values.firstYear} />
      <Fields>
        <Select
          label="Mode de règlement"
          name="paymentMeans"
          placeholder="Choisissez"
          options={PAYMENT_MEANS}
          defaultValue={values.paymentMeans}
          error={errors.paymentMeans}
        />
        <Input
          label="Date d’adhésion"
          name="joinedOn"
          type="date"
          hint="Aujourd’hui si vous la laissez vide."
          defaultValue={values.joinedOn}
          error={errors.joinedOn}
          optional
        />
      </Fields>
      <Checkbox
        id="paymentReceived"
        name="paymentReceived"
        label="Le chèque ou les espèces sont déjà reçus"
        hint="L’adhésion est alors validée tout de suite. Sinon elle attend dans «&nbsp;Règlements à recevoir&nbsp;»."
        defaultChecked={values.paymentReceived === 'on'}
      />
      <Fields>
        <Input
          label="Cotisation, en euros"
          name="fee"
          inputMode="decimal"
          defaultValue={values.fee}
          error={errors.fee}
          autoComplete="off"
          maxLength={12}
        />
        <Input
          label="Don, en euros"
          name="donation"
          inputMode="decimal"
          defaultValue={values.donation}
          error={errors.donation}
          autoComplete="off"
          maxLength={12}
          optional
        />
        <Input
          label="Tarif"
          name="rate"
          hint="Le tarif choisi, s’il y en a plusieurs."
          defaultValue={values.rate}
          error={errors.rate}
          autoComplete="off"
          maxLength={MAX_TEXT_LENGTH}
          optional
        />
        <Input
          label="Adresse e-mail du payeur"
          name="payerEmail"
          type="email"
          hint="Gardée sur l’adhésion seulement."
          defaultValue={values.payerEmail}
          error={errors.payerEmail}
          autoComplete="off"
          maxLength={MAX_EMAIL_LENGTH}
          optional
        />
      </Fields>
      <Textarea
        label="Commentaire interne"
        name="comment"
        hint="Par exemple le numéro du chèque. Jamais montré à la famille."
        defaultValue={values.comment}
        error={errors.comment}
        rows={3}
        maxLength={MAX_COMMENT_LENGTH}
        optional
      />
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer l’adhésion
      </Button>
    </form>
  );
}

export function MembershipForm({
  action,
  initial,
}: {
  action: Action<MembershipFormState>;
  initial: MembershipFormState['values'];
}) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <FormError message={errors.form} />
      <Select
        label="Statut"
        name="status"
        hint="Une adhésion annulée ou remboursée ne compte plus, ni pour la qualité d’adhérent ni pour les doubles."
        options={MEMBERSHIP_STATUSES}
        defaultValue={values.status}
        error={errors.status}
      />
      <Textarea
        label="Commentaire interne"
        name="comment"
        hint="Jamais montré à la famille."
        defaultValue={values.comment}
        error={errors.comment}
        rows={3}
        maxLength={MAX_COMMENT_LENGTH}
        optional
      />
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer l’adhésion
      </Button>
    </form>
  );
}
