export function isSettingsRoute(path: string) {
  return path === "/settings" || path.startsWith("/settings/");
}

export function canAccessSettingsRoute(role: string, path: string) {
  return (
    role === "Company admin" ||
    path === "/settings/profile" ||
    path === "/support" ||
    path === "/complaints"
  );
}

export function hasModuleAccessForRoute(
  path: string,
  activeModule: string,
  effectiveModules: string[],
) {
  return isSettingsRoute(path) || path === "/support" || effectiveModules.includes(activeModule);
}
