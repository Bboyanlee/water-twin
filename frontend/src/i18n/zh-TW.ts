// 繁體中文（台灣）字典：跨頁共用的詞彙。用字統一為「汙泥、汙水」。
export const zhTW = {
  app: { title: '智慧水務數位孿生平台', short: '水務孿生' },
  nav: { overview: '總覽', flow: '流程圖', compare: '控制比較', data: '點位資料', lab: '化驗紀錄' },
  page: { overview: '廠區總覽', flow: '製程流程圖', compare: '傳統控制與 AI 控制比較', data: '點位資料', lab: '化驗紀錄' },
  status: {
    online: '後端已連線',
    offline: '後端未連線',
    checking: '連線中',
    mock: '開發用假資料',
    static: '示範資料',
    staticHint: '感測資料與預設情境的模擬結果是預先算好的合成資料，以 1 秒 = 1 分鐘重播。上傳的資料會在你的瀏覽器裡即時模擬。',
    offlineHint: '連不上後端服務（127.0.0.1:8000）。請確認後端已啟動。',
    retry: '重新連線',
    useMock: '改用假資料',
    loading: '載入中',
    noData: '沒有資料',
    error: '載入失敗',
  },
  /** 控制策略短名（完整說明放在提示文字） */
  controller: { manual: '固定出力', pid: 'PID 控制', ai_mpc: 'AI 控制' } as Record<string, string>,
  category: { water_quality: '水質', operation: '操作', control: '控制', industrial: '工業', event: '事件' } as Record<string, string>,
  linkKind: { water: '水流', recycle: '內循環', sludge: '汙泥', air: '空氣', chemical: '加藥' } as Record<string, string>,
  unitType: {
    influent: '進流', screen: '攔汙柵', equalization: '調勻池', anoxic_tank: '缺氧槽', aerobic_tank: '好氧槽', clarifier: '沉澱池',
    effluent: '放流', blower: '鼓風機', pump: '泵', reactor: '反應槽', chem_tank: '加藥桶', filter: '過濾', ro: 'RO', sludge: '汙泥處理', control_room: '中控室',
  } as Record<string, string>,
};

export type Dict = typeof zhTW;
export default zhTW;
