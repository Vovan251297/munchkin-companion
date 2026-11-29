import { useEffect, useRef, useState } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { registerNativeBackHandler } from "../net";
import {
  getRuleSectionMeta,
  getRulesBySection,
  RULE_SECTIONS,
  searchRulesCatalog,
  type RuleEntry,
  type RuleSectionId,
} from "../model/rulesCatalog";
import {
  BackArrowIcon,
  BookIcon,
  ChevronRightIcon,
  CloseIcon,
  CrownIcon,
  GearIcon,
  HeroIcon,
  ParchmentCard,
  ScrollIcon,
  SearchIcon,
  SwordsIcon,
  TavernBottomNav,
  TavernButton,
  TavernDiceBar,
  TavernInput,
  TavernShell,
  TavernTopBar,
  UsersIcon,
} from "../components/tavern";

function SectionIcon({ id }: { id: RuleSectionId }) {
  switch (id) {
    case "general":
      return <BookIcon size={22} />;
    case "edition2":
      return <ScrollIcon size={22} />;
    case "epic":
      return <CrownIcon size={22} />;
    case "races":
      return <UsersIcon size={22} />;
    case "classes":
      return <HeroIcon size={22} />;
  }
}

function RuleCard({ entry, showSectionBadge }: { entry: RuleEntry; showSectionBadge: boolean }) {
  const sectionMeta = showSectionBadge ? getRuleSectionMeta(entry.section) : null;

  return (
    <ParchmentCard className="tavern-rules-article">
      <div className="tavern-rules-article-head">
        <h2 className="tavern-rules-article-title">{entry.title}</h2>
        <div className="tavern-rules-badges">
          {sectionMeta && (
            <span className="tavern-rules-section-badge">{sectionMeta.title}</span>
          )}
          {entry.badge && <span className="tavern-rules-category">{entry.badge}</span>}
        </div>
      </div>

      <p className="tavern-rules-article-body">{entry.summary}</p>

      {entry.epicTitle && entry.epicBody && (
        <div className="tavern-rules-epic-box">
          <div className="tavern-rules-epic-title">
            <CrownIcon size={15} />
            <span>Эпическая способность (10+ ур.): {entry.epicTitle}</span>
          </div>
          <p className="tavern-rules-epic-body">{entry.epicBody}</p>
        </div>
      )}
    </ParchmentCard>
  );
}

export function RulesScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const [selectedSection, setSelectedSection] = useState<RuleSectionId | null>(null);
  const nativeBackRef = useRef<() => boolean>(() => false);

  const tableScreen = state.role === "admin" ? "admin" : "player";
  const rawQuery = state.rulesQuery;
  const q = rawQuery.trim();

  const isSearchMode = q.length > 0;
  const activeSectionMeta = selectedSection ? getRuleSectionMeta(selectedSection) : null;
  const entries = isSearchMode
    ? searchRulesCatalog(q)
    : selectedSection
      ? getRulesBySection(selectedSection)
      : [];

  const subtitle = isSearchMode
    ? `Найдено статей: ${entries.length}`
    : activeSectionMeta
      ? `${activeSectionMeta.title} · статей: ${entries.length}`
      : "5 разделов · поиск по всему справочнику";

  const handleHeaderBack = () => {
    if (isSearchMode) {
      dispatch(action.setRulesQuery(""));
      return;
    }
    if (selectedSection !== null) {
      setSelectedSection(null);
      return;
    }
    dispatch(action.go(state.partyStarted ? tableScreen : "home"));
  };

  // Системная «Назад» внутри раздела/поиска делает то же, что кнопка в шапке.
  nativeBackRef.current = () => {
    if (selectedSection === null && !isSearchMode) return false;
    handleHeaderBack();
    return true;
  };

  useEffect(() => registerNativeBackHandler(() => nativeBackRef.current()), []);

  return (
    <div className="tavern-table-layout">
      <TavernShell headerVariant="compact" className="tavern-rules">
        <TavernTopBar title="Справочник" subtitle={subtitle} onBack={handleHeaderBack} />

        <div className="tavern-rules-stack">
          <ParchmentCard title="Поиск по справочнику">
            <div className="tavern-rules-search">
              <span className="tavern-rules-search-icon" aria-hidden="true">
                <SearchIcon size={18} />
              </span>
              <TavernInput
                id="rules-search"
                type="text"
                aria-label="Поиск по справочнику"
                placeholder="Расы, классы, фазы, эпик..."
                className={
                  rawQuery
                    ? "tavern-rules-search-input tavern-rules-search-input--with-clear"
                    : "tavern-rules-search-input"
                }
                value={rawQuery}
                onChange={(e) => dispatch(action.setRulesQuery(e.target.value))}
              />
              {rawQuery && (
                <button
                  type="button"
                  className="tavern-rules-clear"
                  aria-label="Очистить поиск"
                  onClick={() => dispatch(action.setRulesQuery(""))}
                >
                  <CloseIcon size={18} />
                </button>
              )}
            </div>
            <p className="tavern-table-note">
              Офлайн-справочник: классика 1.0, правила 2.0, Эпический Манчкин, расы и классы.
            </p>
          </ParchmentCard>

          {isSearchMode ? (
            entries.length === 0 ? (
              <ParchmentCard title="Ничего не найдено">
                <p className="tavern-table-note">По запросу «{q}» статей не найдено.</p>
                <TavernButton
                  variant="parchment"
                  size="action"
                  fullWidth
                  onClick={() => dispatch(action.setRulesQuery(""))}
                >
                  Сбросить поиск
                </TavernButton>
              </ParchmentCard>
            ) : (
              entries.map((entry) => (
                <RuleCard key={entry.id} entry={entry} showSectionBadge />
              ))
            )
          ) : selectedSection === null ? (
            <div className="tavern-rules-sections" role="list" aria-label="Разделы справочника">
              {RULE_SECTIONS.map((section) => {
                const count = getRulesBySection(section.id).length;
                return (
                  <button
                    key={section.id}
                    type="button"
                    className="tavern-rules-section-btn"
                    onClick={() => setSelectedSection(section.id)}
                  >
                    <span className="tavern-rules-section-icon" aria-hidden="true">
                      <SectionIcon id={section.id} />
                    </span>
                    <span className="tavern-rules-section-meta">
                      <span className="tavern-rules-section-title">{section.title}</span>
                      <span className="tavern-rules-section-sub">{section.subtitle}</span>
                    </span>
                    <span className="tavern-rules-section-right">
                      <span className="tavern-rules-section-count">{count}</span>
                      <ChevronRightIcon size={18} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="tavern-rules-section-bar">
                <button
                  type="button"
                  className="tavern-rules-back-btn"
                  onClick={() => setSelectedSection(null)}
                >
                  <BackArrowIcon size={18} />
                  <span>Все разделы</span>
                </button>
                <h2 className="tavern-rules-section-heading">{activeSectionMeta?.title}</h2>
              </div>

              {entries.map((entry) => (
                <RuleCard key={entry.id} entry={entry} showSectionBadge={false} />
              ))}
            </>
          )}
        </div>
      </TavernShell>

      {state.partyStarted && (
        <footer className="tavern-table-footer">
          <TavernDiceBar
            lastRoll={state.diceValue}
            onRoll={() => dispatch(action.rollDice())}
          />

          <TavernBottomNav
            items={[
              {
                id: "table",
                label: "Стол",
                icon: <UsersIcon size={20} />,
                onClick: () => dispatch(action.go(tableScreen)),
              },
              {
                id: "battle",
                label: "Бой",
                icon: <SwordsIcon size={20} />,
                badge: state.battle ? "⚔" : undefined,
                onClick: () => dispatch(action.go("battle")),
              },
              {
                id: "journal",
                label: "Журнал",
                icon: <ScrollIcon size={20} />,
                onClick: () => dispatch(action.go("journal")),
              },
              {
                id: "rules",
                label: "Справочник",
                icon: <BookIcon size={20} />,
                active: true,
                onClick: () => dispatch(action.go("rules")),
              },
              {
                id: "settings",
                label: "Настройки",
                icon: <GearIcon size={20} />,
                onClick: () => dispatch(action.go("settings")),
              },
            ]}
          />
        </footer>
      )}
    </div>
  );
}
