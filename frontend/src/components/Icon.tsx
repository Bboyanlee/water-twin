/** 線條圖示（自繪，20×20 格線） */
const PATHS = {
  overview: 'M3 16.5h14M4.5 16.5V9l5.5-2.5V16.5M10 16.5V4l5.5 2.5v10M7 11v0M7 13.5v0M12.7 9v0M12.7 12v0',
  flow: 'M3 5.5h4.5v4H3zM12.5 3.5H17v4h-4.5zM12.5 12.5H17v4h-4.5zM7.5 7.5H10M10 5.5h2.5M10 5.5v9h2.5',
  compare: 'M10 3v14M3.5 13.5V9M6.5 13.5V6M13.5 13.5V10.5M16.5 13.5V8.5M2.5 16.5h6M11.5 16.5h6',
  data: 'M3 4h14v12.5H3zM3 8h14M3 12.2h14M8 8v8.5',
  lab: 'M8 3h4M8.7 3v5.2L4.2 15.4a1 1 0 0 0 .9 1.6h9.8a1 1 0 0 0 .9-1.6L11.3 8.2V3M6.3 12.5h7.4',
  info: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 9.2v4.3M10 6.6v0',
  play: 'M6.5 4.5v11l9-5.5z',
  pause: 'M7 4.5v11M13 4.5v11',
  upload: 'M10 13V4M6.5 7.5 10 4l3.5 3.5M3.5 12.5v4h13v-4',
  download: 'M10 4v9M6.5 9.5 10 13l3.5-3.5M3.5 12.5v4h13v-4',
  chevron: 'M7 4.5 12.5 10 7 15.5',
  close: 'M5 5l10 10M15 5 5 15',
  reset: 'M4 4.5V8h3.5M4.3 8a6.3 6.3 0 1 1-.6 3.2',
  label: 'M3 5h14v7.5h-5L10 15l-2-2.5H3z',
  search: 'M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM13 13l4 4',
} as const;
export type IconName = keyof typeof PATHS;

export default function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg className={`icon icon-${name}`} width={size} height={size} viewBox="0 0 20 20" fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
