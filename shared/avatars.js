export const mascots = [
  { id: 'fox', label: 'Rubah' },
  { id: 'rabbit', label: 'Kelinci' },
  { id: 'cat', label: 'Kucing' },
  { id: 'bear', label: 'Beruang' },
  { id: 'frog', label: 'Katak' },
  { id: 'panda', label: 'Panda' },
  { id: 'penguin', label: 'Penguin' },
  { id: 'dog', label: 'Anjing' },
  { id: 'capybara', label: 'Kapibara' },
];

export const mascotIds = mascots.map(({ id }) => id);

export function defaultMascot(userId) {
  let hash = 2166136261;
  for (const character of userId) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return mascotIds[(hash >>> 0) % mascotIds.length];
}
