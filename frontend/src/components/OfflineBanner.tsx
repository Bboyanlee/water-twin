import { refreshHealth } from '../api/client';
import { t } from '../i18n';

export function OfflineBanner() {
  const toMock = () => {
    const u = new URL(window.location.href);
    u.searchParams.set('mock', '1');
    window.location.href = u.toString();
  };
  return (
    <div className="notice bad" role="alert">
      <p><b>{t.status.offline}</b>{t.status.offlineHint}</p>
      <button className="btn" onClick={() => void refreshHealth()}>{t.status.retry}</button>
      <button className="btn" onClick={toMock}>{t.status.useMock}</button>
    </div>
  );
}
