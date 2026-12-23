"use client";

import { useEffect, useRef, useState } from "react";
import type { PlatformRow } from "./data";
import {
  makeFilterId,
  matchesCondition,
  operatorsForField,
  pruneEmptyGroups,
  quickOptions,
  flattenConditions,
  validateGroups,
  type FilterCondition,
  type FilterField,
  type FilterGroup,
  type FilterOperator,
  type FilterSchema,
} from "./filtering";

const valueOptionalOperators = new Set([
  "is_empty",
  "not_empty",
  "today",
  "yesterday",
  "this_month",
  "last_month",
]);

function createCondition(schema: FilterSchema): FilterCondition | null {
  const field = schema.fields[0];
  if (!field) return null;
  return {
    id: makeFilterId(),
    field: field.key,
    operator: operatorsForField(field)[0]!.value,
    value: "",
  };
}

function createSimpleGroup(schema: FilterSchema, withStarter = true): FilterGroup {
  const starter = withStarter ? createCondition(schema) : null;
  return {
    id: makeFilterId(),
    join: "and",
    conditions: starter ? [starter] : [],
  };
}

function toSimpleGroups(initial: FilterGroup[], schema: FilterSchema): FilterGroup[] {
  if (!initial.length) return [createSimpleGroup(schema)];
  const conditions = flattenConditions(initial);
  const join = initial[0]?.join === "or" ? "or" : "and";
  if (!conditions.length) return [createSimpleGroup(schema)];
  return [{ id: makeFilterId(), join, conditions: conditions.map((condition) => ({ ...condition })) }];
}

export function AdvancedFilterDrawer({
  schema,
  rows,
  quickFilters,
  initial,
  onApply,
  onClose,
}: {
  schema: FilterSchema;
  rows: PlatformRow[];
  quickFilters: Record<string, string>;
  initial: FilterGroup[];
  onApply: (groups: FilterGroup[]) => void;
  onClose: () => void;
}) {
  const root = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [groups, setGroups] = useState<FilterGroup[]>(() => toSimpleGroups(initial, schema));
  const [error, setError] = useState("");
  const group = groups[0] ?? createSimpleGroup(schema, false);
  const conditions = group.conditions;
  const activeConditionCount = conditions.filter(
    (condition) => valueOptionalOperators.has(condition.operator) || condition.value.trim(),
  ).length;

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () => [
      ...node.querySelectorAll<HTMLElement>(
        "button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])",
      ),
    ];
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1)?.focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0]?.focus();
      }
    };
    node.addEventListener("keydown", onKeyDown);
    return () => {
      node.removeEventListener("keydown", onKeyDown);
      previous?.focus();
    };
  }, []);

  const setPrimaryGroup = (update: (current: FilterGroup) => FilterGroup) => {
    setGroups((current) => {
      const primary = current[0] ?? createSimpleGroup(schema, false);
      return [update(primary)];
    });
  };

  const updateCondition = (conditionId: string, update: Partial<FilterCondition>) => {
    setPrimaryGroup((primary) => {
      const parent = primary.conditions.find((condition) => condition.id === conditionId);
      const parentChanged =
        parent &&
        ((update.field !== undefined && update.field !== parent.field) ||
          (update.value !== undefined && update.value !== parent.value) ||
          (update.operator !== undefined && update.operator !== parent.operator));
      const dependentFields = new Set(
        schema.fields
          .filter((field) => parentChanged && field.dependsOn === parent?.field)
          .map((field) => field.key),
      );
      return {
        ...primary,
        conditions: primary.conditions.map((condition) =>
          condition.id === conditionId
            ? { ...condition, ...update }
            : dependentFields.has(condition.field)
              ? { ...condition, value: "", valueTo: "" }
              : condition,
        ),
      };
    });
    setError("");
  };

  const addCondition = () => {
    const next = createCondition(schema);
    if (!next) return;
    setPrimaryGroup((primary) =>
      primary.conditions.length >= 24
        ? primary
        : { ...primary, conditions: [...primary.conditions, next] },
    );
    setError("");
  };

  const removeCondition = (id: string) => {
    setPrimaryGroup((primary) => ({
      ...primary,
      conditions: primary.conditions.filter((condition) => condition.id !== id),
    }));
  };

  const apply = () => {
    const filled: FilterGroup[] = [
      {
        id: group.id,
        join: group.join,
        conditions: group.conditions.filter(
          (condition) => valueOptionalOperators.has(condition.operator) || condition.value.trim(),
        ),
      },
    ];
    const nonEmpty = pruneEmptyGroups(filled);
    const validation = validateGroups(nonEmpty, schema);
    if (validation) {
      setError(validation);
      return;
    }
    onApply(nonEmpty);
  };

  return (
    <div
      className="filter-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <aside
        ref={root}
        className="filter-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="advanced-filter-title"
        tabIndex={-1}
      >
        <div className="filter-drawer-heading">
          <div>
            <h2 id="advanced-filter-title">More filters</h2>
            <p>Pick a column, choose a rule, and enter a value. Keep it simple—one list of rules.</p>
          </div>
          <button className="icon-button" aria-label="Close more filters" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="filter-drawer-body">
          {!schema.fields.length ? (
            <p className="muted-note">No filterable fields are available on this page.</p>
          ) : (
            <section className="filter-simple-panel" aria-label="Filter rules">
              <div className="filter-match-bar">
                <label className="filter-match-control">
                  <span>Show rows that match</span>
                  <select
                    value={group.join}
                    aria-label="Show rows that match all or any rules"
                    onChange={(event) =>
                      setPrimaryGroup((primary) => ({
                        ...primary,
                        join: event.target.value as FilterGroup["join"],
                      }))
                    }
                  >
                    <option value="and">All of these rules</option>
                    <option value="or">Any of these rules</option>
                  </select>
                </label>
                <span className="filter-match-count">
                  {activeConditionCount} ready
                </span>
              </div>

              {conditions.length ? (
                <ul className="filter-rule-list">
                  {conditions.map((condition, conditionIndex) => {
                    const field =
                      schema.fields.find((item) => item.key === condition.field) ??
                      schema.fields[0];
                    if (!field) return null;
                    const operators = operatorsForField(field);
                    const needsValue = !valueOptionalOperators.has(condition.operator);
                    const parentCondition = field.dependsOn
                      ? conditions.find(
                          (item) => item.id !== condition.id && item.field === field.dependsOn,
                        )
                      : undefined;
                    const parentValue = field.dependsOn ? quickFilters[field.dependsOn] : undefined;
                    const valueRows = parentCondition
                      ? rows.filter((row) => matchesCondition(row, parentCondition, schema))
                      : parentValue
                        ? rows.filter((row) =>
                            (row[field.dependsOn!] ?? "")
                              .split(",")
                              .map((value) => value.trim())
                              .includes(parentValue),
                          )
                        : rows;
                    return (
                      <li className="filter-rule" key={condition.id}>
                        {conditionIndex > 0 && (
                          <p className="filter-rule-join" aria-hidden="true">
                            {group.join === "and" ? "and" : "or"}
                          </p>
                        )}
                        <div className="filter-rule-row">
                          <label>
                            <span>Column</span>
                            <select
                              aria-label={`Rule ${conditionIndex + 1} column`}
                              value={field.key}
                              onChange={(event) => {
                                const next = schema.fields.find(
                                  (item) => item.key === event.target.value,
                                )!;
                                updateCondition(condition.id, {
                                  field: next.key,
                                  operator: operatorsForField(next)[0]!.value,
                                  value: "",
                                  valueTo: "",
                                });
                              }}
                            >
                              {schema.fields.map((item) => (
                                <option key={item.key} value={item.key}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            <span>Rule</span>
                            <select
                              aria-label={`Rule ${conditionIndex + 1} comparison`}
                              value={condition.operator}
                              onChange={(event) =>
                                updateCondition(condition.id, {
                                  operator: event.target.value as FilterOperator,
                                  value: "",
                                  valueTo: "",
                                })
                              }
                            >
                              {operators.map((operator) => (
                                <option key={operator.value} value={operator.value}>
                                  {operator.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          {needsValue ? (
                            <div className="filter-values">
                              <FilterValueInput
                                field={field}
                                operator={condition.operator}
                                rows={valueRows}
                                value={condition.value}
                                onChange={(value) => updateCondition(condition.id, { value })}
                                label={`Rule ${conditionIndex + 1} value`}
                              />
                              {condition.operator === "between" && (
                                <FilterValueInput
                                  field={field}
                                  operator={condition.operator}
                                  rows={valueRows}
                                  value={condition.valueTo ?? ""}
                                  onChange={(value) =>
                                    updateCondition(condition.id, { valueTo: value })
                                  }
                                  label={`Rule ${conditionIndex + 1} end value`}
                                />
                              )}
                            </div>
                          ) : (
                            <p className="filter-rule-note">No value needed</p>
                          )}
                          <button
                            className="quiet-button filter-rule-remove"
                            aria-label={`Remove rule ${conditionIndex + 1}`}
                            onClick={() => removeCondition(condition.id)}
                          >
                            Remove
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="filter-empty-state">
                  <strong>No rules yet</strong>
                  <p>Add a rule to narrow the list by column, status, date, or company.</p>
                </div>
              )}

              <button
                className="secondary-button filter-add-rule"
                disabled={conditions.length >= 24 || !schema.fields.length}
                onClick={addCondition}
              >
                + Add rule
              </button>
            </section>
          )}
          {error && (
            <p className="filter-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="filter-drawer-footer">
          <button
            className="quiet-button"
            onClick={() => {
              setGroups([createSimpleGroup(schema)]);
              setError("");
            }}
          >
            Clear rules
          </button>
          <button className="secondary-button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-button" onClick={apply}>
            Apply filters
          </button>
        </div>
      </aside>
    </div>
  );
}

function FilterValueInput({
  field,
  operator,
  rows,
  value,
  onChange,
  label,
}: {
  field: FilterField;
  operator: FilterOperator;
  rows: PlatformRow[];
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  if (field.kind === "select" || (field.kind === "identifier" && field.dependsOn))
    return (
      <label>
        <span>{field.multiValue ? "Values" : "Value"}</span>
        <select
          aria-label={label}
          multiple={field.multiValue}
          size={field.multiValue ? 3 : undefined}
          value={field.multiValue ? (value ? value.split(",") : []) : value}
          onChange={(event) =>
            onChange(
              field.multiValue
                ? [...event.currentTarget.selectedOptions].map((option) => option.value).join(",")
                : event.target.value,
            )
          }
        >
          <option value="">{field.multiValue ? "Choose values" : "Choose a value"}</option>
          {quickOptions(rows, field).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    );
  if (operator === "last_n_days" || operator === "next_n_days")
    return (
      <label>
        <span>Days</span>
        <input
          aria-label={label}
          type="number"
          min="1"
          max="3650"
          step="1"
          placeholder="e.g. 7"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    );
  return (
    <label>
      <span>
        {field.kind === "number"
          ? `Value${field.unit ? ` (${field.unit})` : ""}`
          : field.kind === "date"
            ? "Date"
            : "Value"}
      </span>
      <input
        aria-label={label}
        type={field.kind === "date" ? "date" : field.kind === "number" ? "number" : "text"}
        step={field.kind === "number" ? "any" : undefined}
        placeholder={
          field.kind === "identifier" && ["in", "not_in"].includes(operator)
            ? "Comma-separated IDs"
            : field.kind === "text"
              ? "Type a value"
              : undefined
        }
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
