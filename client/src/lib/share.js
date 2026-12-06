import { eventTypeLabel, familyName, formatDate, formatDateTime } from './helpers.js';

export function buildShareMessage(config, publicUrl) {
  const family = familyName(config);
  const baby = (config.babyName || '').trim();
  const babyLabel = baby || 'our little one';
  const lines = [
    'Dear friends and family,',
    '',
    `We’re so excited to share our registry for ${babyLabel} with you. Your blessings mean the world to us.`,
    ''
  ];

  if (config.mode === 'born' && config.birthDate) {
    lines.push(`${baby || 'Our little one'} arrived on ${formatDate(config.birthDate)}.`, '');
  } else if (config.dueDate) {
    lines.push(`Baby is due on ${formatDate(config.dueDate)}.`, '');
  }

  if (config.eventEnabled && config.eventDate) {
    const place = config.eventLocation ? ` at ${config.eventLocation}` : '';
    const eventName = config.eventType && config.eventType !== 'other'
      ? ` at our ${eventTypeLabel(config.eventType)}`
      : '';
    lines.push(`We’d love to celebrate with you${eventName} on ${formatDateTime(config.eventDate)}${place}.`, '');
  }

  const guestPassword = config.guestPassword || config.accessPassword || '';
  if ((config.privateRegistry || config.accessPasswordSet) && guestPassword) {
    lines.push(`Guest password: ${guestPassword}`, '');
  }

  lines.push(
    'You can view our registry here:',
    publicUrl,
    '',
    'Gifts are always welcomed.',
    '',
    'With love,',
    family === 'Our' ? 'The family' : family
  );

  return lines.join('\n');
}

export function buildShareSubject(config) {
  return config.babyName ? `${config.babyName}’s Cherish Wish registry` : 'Our Cherish Wish registry';
}

export function buildOwnerSummary(config, publicUrl, adminUrl) {
  const baby = (config.babyName || '').trim() || 'Our little one';
  const lines = [
    `${baby}’s Cherish Wish registry`,
    '',
    `Registry link: ${publicUrl}`,
    `Admin link: ${adminUrl}`,
    ''
  ];

  if (config.mode === 'born' && config.birthDate) {
    lines.push(`Born on: ${formatDate(config.birthDate)}`, '');
  } else if (config.dueDate) {
    lines.push(`Due date: ${formatDate(config.dueDate)}`, '');
  }

  const guestPassword = config.guestPassword || config.accessPassword || '';
  if ((config.privateRegistry || config.accessPasswordSet) && guestPassword) {
    lines.push(`Guest password: ${guestPassword}`, '');
  }

  lines.push(
    'Next steps:',
    '- Add or edit your registry items',
    '- Add PayNow details (optional)',
    '- Make any final tweaks',
    '',
    'Remember your admin password.'
  );

  return lines.join('\n');
}

export function buildOwnerSubject() {
  return 'Your Cherish Wish registry details';
}
