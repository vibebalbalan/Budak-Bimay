import { useId, useRef, useState } from 'react';
import { Check, ImagePlus } from 'lucide-react';
import { mascots } from '../../shared/avatars';
import { useApp } from '../context/AppContext';
import { prepareAvatarPhoto } from '../lib/avatarImage';
import { Avatar } from './Avatar';
import { Button, Dialog, FormError, useSubmit } from './ui';
import '../styles/avatar-editor.css';

export default function AvatarEditor({ open, onClose }) {
  const { session, updateAvatar, notify } = useApp();
  const fileInput = useRef(null);
  const photoRequest = useRef(0);
  const mascotHeading = useId();
  const [draft, setDraft] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [fileError, setFileError] = useState('');
  const avatar = session.user.avatar;
  const selectedMascot = draft ? draft.mascot : avatar?.photoUrl ? null : avatar?.mascot;
  const preview = draft?.photo ? { photoUrl: draft.photo } : (draft ?? avatar);
  const { submit, pending, error, clearError } = useSubmit(async () => {
    if (!draft || processing) return;
    await updateAvatar(draft);
    notify('Foto profil diperbarui.');
    reset();
    onClose();
  });

  function reset() {
    photoRequest.current += 1;
    setProcessing(false);
    setDraft(null);
    setFileError('');
    clearError();
  }

  function close(event) {
    if (pending) {
      event?.preventDefault();
      return;
    }
    reset();
    onClose();
  }

  async function choosePhoto(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file) return;
    const request = ++photoRequest.current;
    setProcessing(true);
    setFileError('');
    clearError();
    try {
      const photo = await prepareAvatarPhoto(file);
      if (request === photoRequest.current) setDraft({ photo });
    } catch (e) {
      if (request === photoRequest.current) {
        setFileError(e.message || 'Foto tidak bisa diproses. Coba pilih foto lain.');
      }
    } finally {
      if (request === photoRequest.current) setProcessing(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Ubah foto profil"
      description="Unggah foto atau pilih satu maskot."
      className="avatar-editor"
    >
      <form className="form-stack" onSubmit={submit}>
        <div className="avatar-editor-preview">
          <Avatar avatar={preview} userId={session.user.id} className="large" label="Pratinjau" />
          <div className="avatar-editor-upload">
            <Button
              variant="secondary"
              disabled={pending}
              loading={processing}
              onClick={() => fileInput.current.click()}
            >
              {!processing && <ImagePlus size={17} aria-hidden="true" />}
              {processing ? 'Menyiapkan foto' : 'Pilih foto'}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
              onChange={choosePhoto}
              hidden
            />
            {processing && (
              <span className="sr-only" role="status">
                Menyiapkan foto
              </span>
            )}
          </div>
        </div>
        <section aria-labelledby={mascotHeading}>
          <h3 id={mascotHeading}>Maskot</h3>
          <div className="avatar-editor-grid">
            {mascots.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                disabled={pending || processing}
                aria-pressed={id === selectedMascot}
                onClick={() => {
                  setDraft({ mascot: id });
                  setFileError('');
                  clearError();
                }}
              >
                <Avatar avatar={{ mascot: id }} />
                <span>{label}</span>
                {id === selectedMascot && (
                  <Check className="avatar-editor-check" size={14} aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        </section>
        <FormError error={fileError || error} />
        <div className="form-actions">
          <Button variant="ghost" onClick={close} disabled={pending}>
            Batal
          </Button>
          <Button type="submit" loading={pending} disabled={!draft || processing}>
            Simpan
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
