import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Coins, Crown, Flame, Skull, Sword, Target, Volume2, VolumeX } from "lucide-react";
import { CLASSES, classById, type ClassId } from "@/game/content";
import { gameApi, getHud, getServerHud, subscribeHud } from "@/game/hud";

function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function Stick({ onChange }: { onChange: (x: number, y: number) => void }) {
  const base = useRef<HTMLDivElement>(null);
  const pid = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  function fromEvent(e: React.PointerEvent) {
    const el = base.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const max = rect.width * 0.36;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(1, len / max);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    setKnob({ x: nx * max, y: ny * max });
    onChange(nx, -ny);
  }

  function release(e: React.PointerEvent) {
    if (pid.current !== e.pointerId) return;
    pid.current = null;
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  }

  return (
    <div
      ref={base}
      className="stick touch-only"
      aria-label="Движение"
      onPointerDown={(e) => {
        pid.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.preventDefault();
        fromEvent(e);
      }}
      onPointerMove={(e) => {
        if (pid.current !== e.pointerId) return;
        fromEvent(e);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

export function GameView() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const vigRef = useRef<HTMLDivElement>(null);
  const hud = useSyncExternalStore(subscribeHud, getHud, getServerHud);
  const [selected, setSelected] = useState<ClassId>("blade");
  const [bootError, setBootError] = useState<string | null>(null);
  const kit = classById(hud.screen === "title" ? selected : hud.classId);
  const low = hud.hpMax > 0 && hud.hp / hud.hpMax < 0.3;

  useEffect(() => {
    const canvas = canvasRef.current;
    const fx = fxRef.current;
    const mini = miniRef.current;
    const vignette = vigRef.current;
    if (!canvas || !fx || !mini || !vignette) return;
    let cancelled = false;
    let dispose = () => {};
    void import("@/game/createGame")
      .then((mod) => {
        if (cancelled) return;
        dispose = mod.startGame({ canvas, fx, mini, vignette });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "Не удалось запустить 3D";
        setBootError(message);
      });
    return () => {
      cancelled = true;
      dispose();
    };
  }, []);

  useEffect(() => {
    if (!hud.ready) return;
    gameApi()?.preview(selected);
  }, [hud.ready, selected]);

  const playing = hud.screen === "play" || hud.screen === "pause";

  return (
    <main className="game-shell" data-game-ready={hud.ready ? "1" : "0"}>
      <canvas ref={canvasRef} className="game-canvas" aria-label="Поле боя" />
      <div className="shade" />
      <div ref={vigRef} className="vignette" />
      <div ref={fxRef} className="fx-layer" />
      <canvas
        ref={miniRef}
        width={192}
        height={192}
        className={playing ? "mini" : "mini mini-hide"}
        aria-hidden="true"
      />

      {hud.toast && playing ? <div className="toast ornate">{hud.toast}</div> : null}

      {playing ? (
        <div className="hud">
          <div className="hud-top">
            <section className={`plate ornate ${low ? "low" : ""}`}>
              <div className="kicker">
                {kit.role} · ур. {hud.level} · ночь {hud.night}
              </div>
              <div className="font-display text-xl leading-none">{kit.name}</div>
              <p className="obj mobile-obj text-sm text-gold-2">{hud.objective}</p>
              <div className="meter" aria-label="Здоровье">
                <span className="hp" style={{ width: `${(hud.hp / hud.hpMax) * 100}%` }} />
              </div>
              <div className="meter" aria-label="Мана">
                <span className="mp" style={{ width: `${(hud.mp / hud.mpMax) * 100}%` }} />
              </div>
              <div className="meter" aria-label="Выносливость">
                <span className="st" style={{ width: `${(hud.stamina / hud.staminaMax) * 100}%` }} />
              </div>
              <div className="stat-row mt-1">
                <span>
                  {Math.ceil(hud.hp)}/{hud.hpMax}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Coins className="size-3.5" aria-hidden="true" />
                  {hud.gold}
                </span>
                <span>{clock(hud.time)}</span>
                {hud.combo > 1 ? <span>Серия {hud.combo}</span> : null}
              </div>
              <button type="button" className="btn-ghost mt-2 px-3 py-1 text-base" onClick={() => gameApi()?.pause()}>
                Пауза
              </button>
            </section>
            <div className="zone">
              <strong>Руины Пепла</strong>
              <span className="text-sm text-gold-2">{hud.objective}</span>
              <p className="fine-hint mt-2">
                WASD — ход, мышь — обзор, ЛКМ или F — удар, Q E R — навыки, пробел — уклон, 1 — зелье
              </p>
            </div>
            <div className="w-16 shrink-0" />
          </div>

          <div className="hud-bottom">
            <Stick onChange={(x, y) => gameApi()?.setJoy(x, y)} />
            <div className="skillbar">
              {kit.skills.map((skill, index) => {
                const cd = hud.skills[index]?.cd ?? 0;
                const max = hud.skills[index]?.max || skill.cd;
                const pct = max > 0 ? Math.min(1, cd / max) : 0;
                const blocked = cd > 0 || hud.mp < skill.cost;
                return (
                  <button
                    key={skill.key}
                    type="button"
                    className="skill"
                    disabled={blocked}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      if (!blocked) gameApi()?.skill(index);
                    }}
                  >
                    <small>{skill.key}</small>
                    <b>{skill.name}</b>
                    {pct > 0 ? <span className="cd-cover" style={{ height: `${pct * 100}%` }} /> : null}
                  </button>
                );
              })}
              <button
                type="button"
                className="skill"
                disabled={hud.potions <= 0 || hud.potionCd > 0 || hud.hp >= hud.hpMax}
                onPointerDown={(e) => {
                  e.preventDefault();
                  gameApi()?.potion();
                }}
              >
                <small>1</small>
                <b>{hud.potions}</b>
                <span className="text-xs text-muted">Зелье</span>
                {hud.potionCd > 0 ? (
                  <span className="cd-cover" style={{ height: `${Math.min(100, (hud.potionCd / 8) * 100)}%` }} />
                ) : null}
              </button>
            </div>
            <div className="cluster touch-only">
              <button
                type="button"
                className="skill"
                onPointerDown={(e) => {
                  e.preventDefault();
                  gameApi()?.dodge();
                }}
              >
                <small>Пробел</small>
                <b>Уклон</b>
              </button>
              <button
                type="button"
                className="atk"
                onPointerDown={(e) => {
                  e.preventDefault();
                  gameApi()?.attackDown();
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  gameApi()?.attackUp();
                }}
                onPointerCancel={() => gameApi()?.attackUp()}
              >
                <small>F</small>
                <b>Удар</b>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {hud.screen === "title" ? (
        <div className="title-layer">
          <header className="panel title-top">
            <p className="kicker inline-flex items-center gap-2">
              <Crown className="size-4" aria-hidden="true" />
              Хроники рубежа
            </p>
            <h1 className="wordmark">Чёрные Пески</h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
              Ночь у руин, где выбирают один путь — клинок, тетиву или огонь. Зачистите лагерь и разбудите Стража Пепла.
            </p>
            <p className="mt-2 text-sm text-gold-2">
              {hud.bestNight > 0 ? `Лучшая ночь: ${hud.bestNight}` : "Первая ночь ещё не пережита"}
            </p>
          </header>
          <section className="panel title-bottom ornate">
            <div className="class-row">
              {CLASSES.map((item) => {
                const Icon = item.id === "blade" ? Sword : item.id === "bow" ? Target : Flame;
                const on = selected === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="class-card"
                    data-on={on ? "true" : "false"}
                    onClick={() => setSelected(item.id)}
                  >
                    <div className="class-role inline-flex items-center gap-1">
                      <Icon className="size-3.5" aria-hidden="true" />
                      {item.role}
                    </div>
                    <div className="class-name">{item.name}</div>
                    <p className="mt-1 text-sm leading-snug text-muted">{item.blurb}</p>
                  </button>
                );
              })}
            </div>
            <div className="kit-line">
              <span>{kit.range}</span>
              {kit.skills.map((skill) => (
                <span key={skill.key}>
                  <b>
                    {skill.key} {skill.name}
                  </b>{" "}
                  {skill.blurb}
                </span>
              ))}
            </div>
            <div className="row-btns">
              <button
                type="button"
                className="btn-gold"
                disabled={!hud.ready || Boolean(bootError)}
                onClick={() => gameApi()?.start(selected)}
              >
                {hud.ready ? "В бой" : "Собираем лагерь…"}
              </button>
            </div>
            <p className="fine-hint">
              На телефоне — рычаг слева и кнопки справа. Тяните взгляд по земле, чтобы повернуть камеру.
            </p>
          </section>
        </div>
      ) : null}

      {hud.screen === "pause" ? (
        <div className="modal-wrap">
          <div className="modal ornate">
            <p className="kicker">Привал</p>
            <h2>Пауза</h2>
            <p className="text-sm text-muted">Руины ждут. Ночь {hud.night} ещё не кончилась.</p>
            <div className="row-btns">
              <button type="button" className="btn-gold" onClick={() => gameApi()?.resume()}>
                Дальше
              </button>
              <button type="button" className="btn-ghost" onClick={() => gameApi()?.toggleShake()}>
                Тряска: {hud.shakeOn ? "вкл" : "выкл"}
              </button>
              <button type="button" className="btn-ghost" onClick={() => gameApi()?.toggleMute()}>
                {hud.muted ? <VolumeX className="mr-1 inline size-4" /> : <Volume2 className="mr-1 inline size-4" />}
                Звук: {hud.muted ? "выкл" : "вкл"}
              </button>
              <button type="button" className="btn-ghost" onClick={() => gameApi()?.menu()}>
                В меню
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {hud.screen === "dead" ? (
        <div className="modal-wrap">
          <div className="modal ornate">
            <Skull className="mx-auto size-8 text-ember" aria-hidden="true" />
            <h2>Вы пали</h2>
            <p className="text-sm text-muted">
              Песок принял вас на ночи {hud.night}. Убито {hud.kills}, золота {hud.gold}, время {clock(hud.time)}.
            </p>
            <div className="row-btns">
              <button type="button" className="btn-ember" onClick={() => gameApi()?.retry()}>
                Ещё раз
              </button>
              <button type="button" className="btn-ghost" onClick={() => gameApi()?.menu()}>
                В меню
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {hud.screen === "win" ? (
        <div className="modal-wrap">
          <div className="modal ornate">
            <Crown className="mx-auto size-8 text-gold" aria-hidden="true" />
            <h2>Ночь пережита</h2>
            <p className="text-sm text-muted">
              Страж пал. До рассвета ещё далеко — ночь {hud.night + 1} будет злее. Золота {hud.gold}, уровень {hud.level}.
            </p>
            <div className="row-btns">
              <button type="button" className="btn-gold" onClick={() => gameApi()?.nextNight()}>
                Следующая ночь
              </button>
              <button type="button" className="btn-ghost" onClick={() => gameApi()?.menu()}>
                В меню
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {bootError ? (
        <div className="error-banner ornate" role="alert">
          Не удалось открыть мир: {bootError}
        </div>
      ) : null}
    </main>
  );
}
