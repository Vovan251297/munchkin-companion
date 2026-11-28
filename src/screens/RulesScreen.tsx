import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { RULES } from "../model/constants";
import {
  EPIC_CLASS_ABILITIES,
  EPIC_ENHANCERS,
  EPIC_RACE_ABILITIES,
  EPIC_RULE_SECTIONS,
} from "../model/epicAbilities";
import {
  BookIcon,
  CloseIcon,
  GearIcon,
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

type RuleArticle = {
  id: string;
  group: "base" | "epic-rules" | "epic-races" | "epic-classes" | "epic-enhancers";
  title: string;
  category: string;
  sourceName?: string;
  setNote?: string;
  paragraphs: readonly string[];
};

const ALL_ARTICLES: readonly RuleArticle[] = [
  ...RULES.filter((r) => r.title !== "Эпические способности").map((r) => ({
    id: `base-${r.title}`,
    group: "base" as const,
    title: r.title,
    category: r.category,
    paragraphs: [r.body],
  })),
  ...EPIC_RULE_SECTIONS.map((s) => ({
    id: `epic-sec-${s.id}`,
    group: "epic-rules" as const,
    title: s.title,
    category: "Эпик · Правила",
    paragraphs: s.body,
  })),
  ...EPIC_RACE_ABILITIES.map((a) => ({
    id: a.id,
    group: "epic-races" as const,
    title: a.title,
    category: `Эпик · ${a.sourceName}`,
    sourceName: a.sourceName,
    setNote: a.setNote,
    paragraphs: [a.description],
  })),
  ...EPIC_CLASS_ABILITIES.map((a) => ({
    id: a.id,
    group: "epic-classes" as const,
    title: a.title,
    category: `Эпик · ${a.sourceName}`,
    sourceName: a.sourceName,
    setNote: a.setNote,
    paragraphs: [a.description],
  })),
  ...EPIC_ENHANCERS.map((a) => ({
    id: a.id,
    group: "epic-enhancers" as const,
    title: a.title,
    category: `Эпик · ${a.sourceName}`,
    sourceName: a.sourceName,
    setNote: a.setNote,
    paragraphs: [a.description],
  })),
];

const GROUP_LABELS: Array<{ group: RuleArticle["group"]; heading: string }> = [
  { group: "base", heading: "Основные правила" },
  { group: "epic-rules", heading: "Эпический Манчкин — общие правила" },
  { group: "epic-races", heading: "Эпические свойства рас" },
  { group: "epic-classes", heading: "Эпические свойства классов" },
  { group: "epic-enhancers", heading: "Усилители рас и классов" },
];

function ArticleCard({ article }: { article: RuleArticle }) {
  return (
    <ParchmentCard className="tavern-rules-article">
      <div className="tavern-rules-article-head">
        <h2 className="tavern-rules-article-title">{article.title}</h2>
        <span className="tavern-rules-category">{article.category}</span>
      </div>
      {article.setNote && <p className="tavern-rules-set-note">{article.setNote}</p>}
      {article.paragraphs.map((p, idx) => (
        <p key={idx} className="tavern-rules-article-body">
          {p}
        </p>
      ))}
    </ParchmentCard>
  );
}

export function RulesScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const tableScreen = state.role === "admin" ? "admin" : "player";
  const rawQuery = state.rulesQuery;
  const q = rawQuery.trim().toLowerCase();

  const results = q
    ? ALL_ARTICLES.filter((r) =>
        [r.title, r.category, r.sourceName ?? "", r.setNote ?? "", ...r.paragraphs]
          .join(" ")
          .toLowerCase()
          .includes(q),
      )
    : ALL_ARTICLES;

  return (
    <div className="tavern-table-layout">
      <TavernShell headerVariant="compact" className="tavern-rules">
        <TavernTopBar
          title="Справочник"
          subtitle={
            q
              ? `Найдено разделов: ${results.length}`
              : "Основные правила и Эпический Манчкин"
          }
          onBack={() => dispatch(action.go(state.partyStarted ? tableScreen : "home"))}
        />

        <div className="tavern-rules-stack">
          <ParchmentCard title="Поиск по справочнику">
            <div className="tavern-rules-search">
              <span className="tavern-rules-search-icon" aria-hidden="true">
                <SearchIcon size={18} />
              </span>
              <TavernInput
                id="rules-search"
                aria-label="Поиск по справочнику"
                placeholder="Расы, классы, бои..."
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
              Офлайн-справочник: базовые памятки и официальные правила дополнения «Эпический
              Манчкин».
            </p>
          </ParchmentCard>

          {results.length === 0 ? (
            <ParchmentCard title="Поиск не дал результатов">
              <p className="tavern-table-note">По запросу ничего не найдено</p>
              <TavernButton
                variant="parchment"
                size="action"
                fullWidth
                onClick={() => dispatch(action.setRulesQuery(""))}
              >
                Сбросить поиск
              </TavernButton>
            </ParchmentCard>
          ) : q ? (
            results.map((article) => <ArticleCard key={article.id} article={article} />)
          ) : (
            GROUP_LABELS.map(({ group, heading }) => {
              const items = results.filter((a) => a.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group} className="tavern-rules-group">
                  <h2 className="tavern-rules-group-title">{heading}</h2>
                  {items.map((article) => (
                    <ArticleCard key={article.id} article={article} />
                  ))}
                </div>
              );
            })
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
