import { describe, expect, it } from "vitest";
import { sections, subscriptions, type PlatformRow } from "./data";
import {
  filterRows,
  filterPresets,
  filterSchemas,
  groupsForPreset,
  matchesCondition,
  operatorsForField,
  parseFilterGroups,
  validateGroups,
  type FilterGroup,
  type FilterSchema,
} from "./filtering";

const schema: FilterSchema = {
  fields: [
    { key: "status", label: "Status", kind: "select" },
    { key: "quantity", label: "Quantity", kind: "number" },
    { key: "registered", label: "Registered", kind: "date" },
    { key: "notes", label: "Notes", kind: "text", safeInUrl: false },
  ],
  quickFields: ["status"],
  searchFields: ["status"],
};
const rows: PlatformRow[] = [
  { id: "a", status: "Trial", quantity: "7", registered: "03 Nov 2026", notes: "hidden value" },
  { id: "b", status: "Active", quantity: "18", registered: "12 Feb 2026", notes: "another" },
  { id: "c", status: "Active", quantity: "—", registered: "—", notes: "hidden value" },
];
const moneySchema: FilterSchema = {
  fields: [{ key: "amount", label: "Amount", kind: "number", financial: true, unit: "INR" }],
  quickFields: [],
  searchFields: [],
};
const moneyRows: PlatformRow[] = [
  { id: "a", amount: "₹1,000.10" },
  { id: "b", amount: "₹1,000.11" },
  { id: "c", amount: "—" },
];
const operatorSchema: FilterSchema = {
  fields: [
    { key: "name", label: "Name", kind: "text" },
    { key: "id", label: "Identifier", kind: "identifier" },
    { key: "modules", label: "Modules", kind: "select", multiValue: true },
    { key: "created", label: "Created", kind: "date" },
    { key: "api", label: "API usage", kind: "number" },
  ],
  quickFields: [],
  searchFields: [],
};
const operatorRows: PlatformRow[] = [
  {
    id: "one",
    name: "Northstar Medical",
    modules: "CRM, Finance",
    created: new Date().toISOString(),
    api: "18k / 100k",
  },
  { id: "two", name: "Axis Industrial", modules: "CRM", created: "2020-01-01", api: "2k / 25k" },
  { id: "three", name: "Harbor Systems", created: "2021-01-01" },
];

describe("platform filter engine", () => {
  it("has a route filter schema for every resource directory", () => {
    expect(Object.keys(filterSchemas).sort()).toEqual(Object.keys(sections).sort());
  });

  it("keeps built-in presets within supported fields and backed by matching demo rows", () => {
    for (const [route, presets] of Object.entries(filterPresets)) {
      const schema = filterSchemas[route]!;
      const routeRows = sections[route]!.rows;
      for (const preset of presets) {
        expect(
          Object.keys(preset.quick ?? {}).every((key) => schema.quickFields.includes(key)),
        ).toBe(true);
        const groups = groupsForPreset(preset);
        expect(validateGroups(groups, schema)).toBe("");
        // Static fixtures are cleared while live directories are connected; skip empty sections.
        if (!routeRows.length) continue;
        expect(
          filterRows(routeRows, schema, "", preset.quick ?? {}, groups).length,
          `${route}/${preset.id} should match at least one demo row`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("filters subscriptions by the related company's lifecycle and registration date", () => {
    const subscriptionRows = subscriptions.map((row) => ({ ...row }));
    expect(
      filterRows(
        subscriptionRows,
        filterSchemas.subscriptions!,
        "",
        { status: "Active" },
        [
          {
            id: "company-cohort",
            join: "and",
            conditions: [
              { id: "lifecycle", field: "companyStatus", operator: "equals", value: "Active" },
              {
                id: "registered",
                field: "companyRegistered",
                operator: "between",
                value: "2026-01-01",
                valueTo: "2026-12-31",
              },
            ],
          },
        ],
      ).map((row) => row.id),
    ).toEqual(["sub_01J001", "sub_01J003"]);
  });

  it("combines quick filters, allowlisted search, and AND/OR groups", () => {
    const groups: FilterGroup[] = [
      {
        id: "g1",
        join: "or",
        conditions: [
          { id: "c1", field: "quantity", operator: "greater_than", value: "10" },
          { id: "c2", field: "registered", operator: "after", value: "2026-10-01" },
        ],
      },
    ];
    expect(
      filterRows(rows, schema, "active", { status: "Active" }, groups).map((row) => row.id),
    ).toEqual(["b"]);
    expect(filterRows(rows, schema, "hidden value", {}, []).map((row) => row.id)).toEqual([]);
  });

  it("evaluates nested groups and relative date inputs", () => {
    const groups: FilterGroup[] = [
      {
        id: "root",
        join: "and",
        conditions: [{ id: "active", field: "status", operator: "equals", value: "Active" }],
        groups: [
          {
            id: "nested",
            join: "or",
            conditions: [
              { id: "large", field: "quantity", operator: "greater_than", value: "100" },
            ],
            groups: [
              {
                id: "deep",
                join: "and",
                conditions: [
                  { id: "old", field: "registered", operator: "before", value: "2026-03-01" },
                ],
              },
            ],
          },
        ],
      },
    ];
    expect(filterRows(rows, schema, "", {}, groups).map((row) => row.id)).toEqual(["b"]);
    expect(
      validateGroups(
        [
          {
            id: "relative",
            join: "and",
            conditions: [{ id: "days", field: "registered", operator: "last_n_days", value: "14" }],
          },
        ],
        schema,
      ),
    ).toBe("");
  });

  it("matches IST display timestamps used by live audit rows", () => {
    const auditSchema: FilterSchema = {
      fields: [{ key: "timestamp", label: "Event date", kind: "date" }],
      quickFields: [],
      searchFields: [],
    };
    const auditRowsForFilter: PlatformRow[] = [
      { id: "recent", timestamp: "17 Dec 2026, 07:10:33 pm" },
      { id: "old", timestamp: "01 Jan 2020, 09:00:00 am" },
    ];
    expect(
      filterRows(auditRowsForFilter, auditSchema, "", {}, [
        {
          id: "recent-week",
          join: "and",
          conditions: [{ id: "days", field: "timestamp", operator: "last_n_days", value: "7" }],
        },
      ]).map((row) => row.id),
    ).toEqual(["recent"]);
  });

  it("keeps null separate from zero and validates numeric ranges", () => {
    const conditions: FilterGroup[] = [
      {
        id: "g1",
        join: "and",
        conditions: [
          { id: "c1", field: "quantity", operator: "between", value: "10", valueTo: "5" },
        ],
      },
    ];
    expect(validateGroups(conditions, schema)).toContain("minimum must not exceed maximum");
    expect(
      filterRows(rows, schema, "", {}, [
        {
          id: "g2",
          join: "and",
          conditions: [{ id: "c2", field: "quantity", operator: "is_empty", value: "" }],
        },
      ]).map((row) => row.id),
    ).toEqual(["c"]);
  });

  it("compares currency values in exact minor units", () => {
    expect(
      filterRows(moneyRows, moneySchema, "", {}, [
        {
          id: "money",
          join: "and",
          conditions: [{ id: "amount", field: "amount", operator: "equals", value: "1000.10" }],
        },
      ]).map((row) => row.id),
    ).toEqual(["a"]);
    expect(
      filterRows(moneyRows, moneySchema, "", {}, [
        {
          id: "money-range",
          join: "and",
          conditions: [
            {
              id: "amount",
              field: "amount",
              operator: "between",
              value: "1000.10",
              valueTo: "1000.10",
            },
          ],
        },
      ]).map((row) => row.id),
    ).toEqual(["a"]);
    expect(
      validateGroups(
        [
          {
            id: "bad-money",
            join: "and",
            conditions: [{ id: "amount", field: "amount", operator: "equals", value: "1000.101" }],
          },
        ],
        moneySchema,
      ),
    ).toContain("up to 2 decimal places");
  });

  it("supports text, identifier-list, multi-select, and relative-date operators", () => {
    expect(operatorsForField(operatorSchema.fields[2]!).map((operator) => operator.value)).toEqual([
      "any_of",
      "none_of",
      "is_empty",
      "not_empty",
    ]);
    expect(
      operatorsForField({ key: "status", label: "Status", kind: "select" }).map(
        (operator) => operator.value,
      ),
    ).toEqual(["equals", "not_equals", "is_empty", "not_empty"]);
    expect(
      operatorsForField({ key: "amount", label: "Amount", kind: "number", financial: true }).map(
        (operator) => operator.value,
      ),
    ).toEqual(["equals", "greater_than", "less_than", "between", "is_empty", "not_empty"]);
    expect(
      operatorsForField({ key: "rollout", label: "Rollout", kind: "number", unit: "%" }).map(
        (operator) => operator.value,
      ),
    ).toEqual(["greater_than", "less_than", "between", "is_empty", "not_empty"]);
    expect(
      filterRows(operatorRows, operatorSchema, "", {}, [
        {
          id: "text",
          join: "and",
          conditions: [{ id: "x", field: "name", operator: "starts_with", value: "north" }],
        },
      ]).map((row) => row.id),
    ).toEqual(["one"]);
    expect(
      filterRows(operatorRows, operatorSchema, "", {}, [
        {
          id: "ids",
          join: "and",
          conditions: [{ id: "x", field: "id", operator: "in", value: "missing,one" }],
        },
      ]).map((row) => row.id),
    ).toEqual(["one"]);
    expect(
      filterRows(operatorRows, operatorSchema, "", {}, [
        {
          id: "modules",
          join: "and",
          conditions: [
            { id: "x", field: "modules", operator: "any_of", value: "Finance,Operations" },
          ],
        },
      ]).map((row) => row.id),
    ).toEqual(["one"]);
    expect(
      filterRows(operatorRows, operatorSchema, "", {}, [
        {
          id: "modules-none",
          join: "and",
          conditions: [{ id: "x", field: "modules", operator: "none_of", value: "Finance" }],
        },
      ]).map((row) => row.id),
    ).toEqual(["two", "three"]);
    expect(
      filterRows(operatorRows, operatorSchema, "", {}, [
        {
          id: "usage",
          join: "and",
          conditions: [{ id: "x", field: "api", operator: "greater_than", value: "10000" }],
        },
      ]).map((row) => row.id),
    ).toEqual(["one"]);
    expect(
      filterRows(operatorRows, operatorSchema, "", {}, [
        {
          id: "date",
          join: "and",
          conditions: [{ id: "x", field: "created", operator: "today", value: "" }],
        },
      ]).map((row) => row.id),
    ).toEqual(["one"]);
    expect(
      validateGroups(
        [
          {
            id: "date-range",
            join: "and",
            conditions: [{ id: "x", field: "created", operator: "last_n_days", value: "0" }],
          },
        ],
        operatorSchema,
      ),
    ).toContain("from 1 to 3650");
    const notEqual = { id: "x", field: "quantity", operator: "not_equals" as const, value: "7" };
    expect(matchesCondition(rows[1]!, notEqual, schema)).toBe(true);
    expect(
      filterRows(rows, schema, "", {}, [
        { id: "not-equal", join: "and", conditions: [notEqual] },
      ]).map((row) => row.id),
    ).toEqual(["b"]);
  });

  it("rejects malformed or unsafe URL groups without changing OR semantics", () => {
    const parsed = parseFilterGroups(
      JSON.stringify([
        {
          id: "x",
          join: "and",
          conditions: [
            { id: "a", field: "notes", operator: "contains", value: "private" },
            { id: "b", field: "unknown", operator: "equals", value: "x" },
            { id: "c", field: "status", operator: "contains", value: "Active" },
          ],
        },
      ]),
      schema,
    );
    expect(parsed).toEqual([]);
    const malformedChild = parseFilterGroups(
      JSON.stringify([
        {
          join: "or",
          conditions: [{ field: "status", operator: "equals", value: "Active" }],
          groups: [
            {
              join: "or",
              conditions: [{ field: "notes", operator: "contains", value: "private" }],
            },
          ],
        },
      ]),
      schema,
    );
    expect(malformedChild).toEqual([]);
    expect(parseFilterGroups("not json", schema)).toEqual([]);
  });

  it("filters live backup rows by search, type, status, and recovery readiness", () => {
    const schema = filterSchemas.backups;
    const backupRows: PlatformRow[] = [
      {
        id: "scope-postgresql",
        backup: "PostgreSQL company catalog",
        kind: "Recovery scope",
        created: "16 Dec 2026, 05:10 pm",
        scope: "Managed PostgreSQL",
        status: "Healthy",
        severity: "Healthy",
        retention: "30 days",
        recovery: "Ready",
        size: "—",
        checksum: "—",
        source: "Live platform read",
        issue: "None",
      },
      {
        id: "BKP-000001",
        backup: "On-demand platform backup",
        kind: "Backup job",
        created: "16 Dec 2026, 05:11 pm",
        scope: "Platform catalog",
        status: "Succeeded",
        severity: "Healthy",
        retention: "30 days",
        recovery: "Not verified",
        size: "2.0 KB",
        checksum: "abcdef123456",
        source: "Live platform snapshot",
        issue: "None",
      },
    ];
    expect(schema).toBeDefined();
    expect(filterRows(backupRows, schema!, "postgresql", {}, []).map((row) => row.id)).toEqual([
      "scope-postgresql",
    ]);
    expect(
      filterRows(
        backupRows,
        schema!,
        "",
        { kind: "Backup job", status: "Succeeded", recovery: "Not verified" },
        [],
      ).map((row) => row.id),
    ).toEqual(["BKP-000001"]);
  });
});
