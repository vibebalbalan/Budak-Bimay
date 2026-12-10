import { useState } from 'react';
import { defaultMascot, mascotIds } from '../../shared/avatars';

export function Avatar({ avatar, className = '', label, userId = '' }) {
  const [failedPhoto, setFailedPhoto] = useState(null);
  const mascot = mascotIds.includes(avatar?.mascot) ? avatar.mascot : defaultMascot(userId);
  const tile = mascotIds.indexOf(mascot);
  const photoUrl = avatar?.photoUrl;

  return (
    <span
      className={`avatar ${className}`}
      style={{ backgroundPosition: `${(tile % 3) * 50}% ${Math.floor(tile / 3) * 50}%` }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {photoUrl && photoUrl !== failedPhoto && (
        <img alt="" src={photoUrl} onError={() => setFailedPhoto(photoUrl)} />
      )}
    </span>
  );
}
