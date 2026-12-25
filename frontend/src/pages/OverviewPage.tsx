import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Layout, Limits, Plant, Tag } from '../api/types';
import ErrorBoundary from '../components/ErrorBoundary';
import Icon from '../components/Icon';
import AlarmPanel from '../components/overview/AlarmPanel';
import EffluentPanel from '../components/overview/EffluentPanel';
import { EnergyPanel, InfluentPanel } from '../components/overview/ReadingsPanels';
import TrendPanel from '../components/overview/TrendPanel';
import SceneKey, { ColorSwitch } from '../components/SceneKey';
import UnitDrawer from '../components/UnitDrawer';
import type { Alarm } from '../hooks/useAlarms';
import type { LiveState } from '../hooks/useLive';
import { effluentRows, FlowNormalizer } from '../lib/vars';
import PlantScene from '../three/PlantScene';
import type { ColorMode } from '../three/scene';

interface Props { plant: Plant; layout: Layout; tags: Tag[]; limits: Limits; live: LiveState; alarms: Alarm[] }

export default function OverviewPage({ plant, layout, tags, limits, live, alarms }: Props) {
  const [colorMode, setColorMode] = useState<ColorMode>('do');
  const [showLabels, setShowLabels] = useState(true);
  const [resetKey, setResetKey] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const normalizer = useMemo(() => new FlowNormalizer(), [plant.id]);
  const getVars = useCallback(() => live.varsRef.current, [live.varsRef]);
  useEffect(() => setSelected(null), [plant.id]);
  const rows = effluentRows(live.vars, limits, tags);
  const unit = layout.units.find((u) => u.id === selected);

  return (
    <div className="overview">
      <section className="panel scene-panel" aria-label="廠區 3D 圖">
        <div className="scene-bar">
          {plant.has_simulator && <ColorSwitch value={colorMode} onChange={setColorMode} />}
          <span className="spacer" />
          <button className="btn quiet" aria-label="標籤" aria-pressed={showLabels} onClick={() => setShowLabels((s) => !s)}><Icon name="label" /><span>標籤</span></button>
          <button className="btn quiet" aria-label="重設視角" onClick={() => setResetKey((k) => k + 1)}><Icon name="reset" /><span>重設視角</span></button>
        </div>
        <ErrorBoundary>
          <PlantScene layout={layout} tags={tags} getVars={getVars} normalizer={normalizer} limits={limits} colorMode={colorMode} showLabels={showLabels} selectedId={selected} onSelect={setSelected} resetKey={resetKey} topInset={48} />
        </ErrorBoundary>
        <SceneKey layout={layout} note="點選單元看量測值，拖曳可旋轉" />
        {unit && <UnitDrawer unit={unit} tags={tags.filter((x) => x.unit_id === unit.id)} live={live} onClose={() => setSelected(null)} />}
      </section>
      <div className="overview-side">
        <EffluentPanel rows={rows} />
        <EnergyPanel plant={plant} tags={tags} live={live} />
        <AlarmPanel alarms={alarms} onSelect={setSelected} />
      </div>
      <div className="overview-foot">
        <InfluentPanel tags={tags} units={layout.units} live={live} />
        <TrendPanel tags={tags} units={layout.units} live={live} />
      </div>
    </div>
  );
}
