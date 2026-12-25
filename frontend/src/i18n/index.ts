import zhTW from './zh-TW';

export const t = zhTW;

/** 「示範市政汙水廠（A/O 前置脫硝，BSM1）」→ 主名稱與括號內說明 */
export function splitName(name: string): [string, string] {
  const m = /^(.*?)（(.*)）$/.exec(name);
  return m ? [m[1], m[2]] : [name, ''];
}
