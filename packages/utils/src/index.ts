export function assertNever(value: never): never {
  throw new Error("Unexpected value: " + String(value));
}

export * from "./tenant-optional-features";
export * from "./tenant-module-access";
