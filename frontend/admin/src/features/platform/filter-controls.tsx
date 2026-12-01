"use client";

import { useEffect, useRef, useState } from "react";
import type { PlatformRow } from "./data";
import {
  makeFilterId,
  matchesCondition,
  mapFilterGroups,
  operatorsForField,
  pruneEmptyGroups,
  quickOptions,
  removeFilterGroup,
  flattenConditions,
  validateGroups,
  type FilterCondition,
  type FilterField,
  type FilterGroup,
  type FilterOperator,
  type FilterSchema,
} from "./filtering";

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
  const [groups, setGroups] = useState<FilterGroup[]>(() =>
    initial.length ? initial : [{ id: makeFilterId(), join: "and", conditions: [] }],
  );
  const [error, setError] = useState("");
  const activeConditionCount = flattenConditions(groups).length;
  const countGroups = (items: FilterGroup[]): number =>
    items.reduce((count, group) => count + 1 + countGroups(group.groups ?? []), 0);
  const groupCount = countGroups(groups);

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

  const updateCondition = (conditionId: string, update: Partial<FilterCondition>) => {
    setGroups((current) => {
      let parent: FilterCondition | undefined;
      flattenConditions(current).some((condition) => {
        if (condition.id === conditionId) parent = condition;
        return Boolean(parent);
      });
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
      return mapFilterGroups(current, (group) => ({
        ...group,
        conditions: group.conditions.map((condition) =>
          condition.id === conditionId
            ? { ...condition, ...update }
            : dependentFields.has(condition.field)
              ? { ...condition, value: "", valueTo: "" }
              : condition,
        ),
      }));
    });
    setError("");
  };

  const addCondition = (groupId: string) => {
    const field = schema.fields[0];
    if (!field) return;
    setGroups((current) =>
      flattenConditions(current).length >= 24
        ? current
        : mapFilterGroups(current, (group) =>
            group.id === groupId
              ? {
                  ...group,
                  conditions: [
                    ...group.conditions,
                    {
                      id: makeFilterId(),
                      field: field.key,
                      operator: operatorsForField(field)[0]!.value,
                      value: "",
                    },
                  ],
                }
              : group,
          ),
    );
    setError("");
  };

  const addGroup = (parentId?: string) => {
    const group: FilterGroup = { id: makeFilterId(), join: "and", conditions: [] };
    setGroups((current) =>
      parentId
        ? mapFilterGroups(current, (item) =>
            item.id === parentId ? { ...item, groups: [...(item.groups ?? []), group] } : item,
          )
        : [...current, group],
    );
    setError("");
  };

  const updateJoin = (id: string, join: FilterGroup["join"]) =>
    setGroups((current) =>
      mapFilterGroups(current, (group) => (group.id === id ? { ...group, join } : group)),
    );

  const removeCondition = (id: string) => {
    setGroups((current) =>
      pruneEmptyGroups(
        mapFilterGroups(current, (group) => ({
          ...group,
          conditions: group.conditions.filter((condition) => condition.id !== id),
        })),
      ),
    );
  };

  const renderGroup = (group: FilterGroup, index: string, depth: number): React.ReactNode => (
    <section
      className={depth === 1 ? "filter-group" : "filter-group nested-filter-group"}
      key={group.id}
      aria-label={`Filter group ${index}`}
    >
      <div className="filter-group-heading">
        <strong>Group {index}</strong>
        <label>
          <span>Match conditions</span>
          <select
            value={group.join}
            aria-label={`Match conditions in group ${index}`}
            onChange={(event) => updateJoin(group.id, event.target.value as FilterGroup["join"])}
          >
            <option value="and">All (AND)</option>
            <option value="or">Any (OR)</option>
          </select>
        </label>
        {(depth > 1 || groups.length > 1) && (
          <button
            className="quiet-button"
            onClick={() => setGroups((current) => removeFilterGroup(current, group.id))}
          >
            Remove group
          </button>
        )}
      </div>
      {group.conditions.map((condition, conditionIndex) => {
        const field =
          schema.fields.find((item) => item.key === condition.field) ?? schema.fields[0];
        if (!field) return null;
        const operators = operatorsForField(field);
        const needsValue = ![
          "is_empty",
          "not_empty",
          "today",
          "yesterday",
          "this_month",
          "last_month",
        ].includes(condition.operator);
        const parentCondition = field.dependsOn
          ? group.conditions.find(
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
          <div className="filter-condition" key={condition.id}>
            <span className="filter-condition-label">
              {conditionIndex ? group.join.toUpperCase() : "WHERE"}
            </span>
            <label>
              <span>Field</span>
              <select
                aria-label={`Group ${index} condition ${conditionIndex + 1} field`}
                value={field.key}
                onChange={(event) => {
                  const next = schema.fields.find((item) => item.key === event.target.value)!;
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
              <span>Operator</span>
              <select
                aria-label={`Group ${index} condition ${conditionIndex + 1} operator`}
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
            {needsValue && (
              <div className="filter-values">
                <FilterValueInput
                  field={field}
                  operator={condition.operator}
                  rows={valueRows}
                  value={condition.value}
                  onChange={(value) => updateCondition(condition.id, { value })}
                  label={`Group ${index} condition ${conditionIndex + 1} value`}
                />
                {condition.operator === "between" && (
                  <FilterValueInput
                    field={field}
                    operator={condition.operator}
                    rows={valueRows}
                    value={condition.valueTo ?? ""}
                    onChange={(value) => updateCondition(condition.id, { valueTo: value })}
                    label={`Group ${index} condition ${conditionIndex + 1} maximum`}
                  />
                )}
              </div>
            )}
            <button
              className="icon-button remove-condition"
              aria-label={`Remove ${field.label} condition`}
              onClick={() => removeCondition(condition.id)}
            >
              ×
            </button>
          </div>
        );
      })}
      {group.groups?.map((child, childIndex) =>
        renderGroup(child, `${index}.${childIndex + 1}`, depth + 1),
      )}
      <div className="filter-group-actions">
        <button
          className="quiet-button"
          disabled={activeConditionCount >= 24}
          onClick={() => addCondition(group.id)}
        >
          + Add condition
        </button>
        {depth < 3 && (
          <button
            className="quiet-button"
            disabled={groupCount >= 8}
            onClick={() => addGroup(group.id)}
          >
            + Add nested group
          </button>
        )}
      </div>
    </section>
  );

  const apply = () => {
    const nonEmpty = pruneEmptyGroups(groups);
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
            <span className="eyebrow">FILTER BUILDER</span>
            <h2 id="advanced-filter-title">Advanced filters</h2>
            <p>
              {activeConditionCount} active{" "}
              {activeConditionCount === 1 ? "condition" : "conditions"} · Groups combine with AND;
              each group can use AND or OR.
            </p>
          </div>
          <button className="icon-button" aria-label="Close advanced filters" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="filter-drawer-body">
          {groups.map((group, groupIndex) => renderGroup(group, String(groupIndex + 1), 1))}
          <button
            className="quiet-button add-filter-group"
            disabled={groupCount >= 8}
            onClick={() => addGroup()}
          >
            + Add condition group
          </button>
          {error && (
            <p className="filter-error" role="alert">
              {error}
            </p>
          )}
          {!schema.fields.length && (
            <p className="muted-note">No filterable metadata is available for this page.</p>
          )}
        </div>
        <div className="filter-drawer-footer">
          <button
            className="quiet-button"
            onClick={() => {
              setGroups([{ id: makeFilterId(), join: "and", conditions: [] }]);
              setError("");
            }}
          >
            Reset draft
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
          <option value="">Choose a value</option>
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
        <span>Days (1–3650)</span>
        <input
          aria-label={label}
          type="number"
          min="1"
          max="3650"
          step="1"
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
            : undefined
        }
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
