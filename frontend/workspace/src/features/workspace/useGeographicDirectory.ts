"use client";

import { useEffect, useState } from "react";

type LocationOption = { id: string; name: string; slug?: string };
type CountryOption = { id: string; name: string; levels: string[] };
type Result<T> = { key: string; items: T[]; error?: string };

const adminBase = "https://api.openadmindata.org/api/v1";
const indiaBase = "https://india-lgd-index-api.vercel.app/v1";
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const sorted = <T extends { name: string }>(items: T[]) => items.sort((a, b) => a.name.localeCompare(b.name));

async function json(url: string, signal: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  const timeout = window.setTimeout(cancel, 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Location directory returned ${response.status}`);
    return await response.json() as unknown;
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
  }
}

function parseCountries(value: unknown): CountryOption[] {
  if (!isObject(value) || !Array.isArray(value.countries)) throw new Error("Invalid country directory response");
  const items = value.countries.flatMap((country: unknown) => {
    if (!isObject(country) || typeof country.code !== "string" || !/^[a-z]{2}$/i.test(country.code) || typeof country.name_en !== "string" || !Array.isArray(country.levels)) return [];
    const levels = country.levels.flatMap((level: unknown) => isObject(level) && typeof level.key === "string" && /^[a-z_]+$/.test(level.key) ? [level.key] : []);
    return [{ id: country.code.toUpperCase(), name: country.name_en, levels }];
  });
  if (!items.length) throw new Error("Country directory is empty");
  return sorted(items);
}

function parseLocations(value: unknown, provider: "india" | "world", children = false): LocationOption[] {
  if (!isObject(value)) throw new Error("Invalid location directory response");
  if (provider === "world" && children && value.children === null) return [];
  const source = provider === "india" ? value.data : children && isObject(value.children) ? value.children.entities : value.entities;
  if (!Array.isArray(source)) throw new Error("Invalid location directory response");
  return sorted(source.flatMap((item: unknown) => {
    if (!isObject(item)) return [];
    if (provider === "india" && typeof item.code === "string" && /^\d+$/.test(item.code) && typeof item.name === "string") return [{ id: item.code, name: item.name }];
    if (provider === "world" && typeof item.id === "string" && typeof item.name_en === "string" && typeof item.slug === "string" && /^[a-z0-9-]+$/.test(item.slug)) return [{ id: item.id, name: item.name_en, slug: item.slug }];
    return [];
  }));
}

export function useGeographicDirectory(country: string, stateId: string) {
  const [retry, setRetry] = useState(0);
  const [countriesResult, setCountriesResult] = useState<Result<CountryOption>>({ key: "", items: [] });
  const [statesResult, setStatesResult] = useState<Result<LocationOption>>({ key: "", items: [] });
  const [districtsResult, setDistrictsResult] = useState<Result<LocationOption>>({ key: "", items: [] });
  const countriesKey = `countries:${retry}`;
  useEffect(() => {
    const controller = new AbortController();
    void json(`${adminBase}/countries.json`, controller.signal).then((value) => setCountriesResult({ key: countriesKey, items: parseCountries(value) })).catch(() => { if (!controller.signal.aborted) setCountriesResult({ key: countriesKey, items: [], error: "Could not load the country directory." }); });
    return () => controller.abort();
  }, [countriesKey]);
  const countries = countriesResult.key === countriesKey ? countriesResult.items : [];
  const countryInfo = countries.find((item) => item.id === country);
  const level = countryInfo?.levels[0];
  const statesKey = `${country}:${country === "IN" ? "lgd" : level ?? "pending"}:${retry}`;
  useEffect(() => {
    if (!country || (country !== "IN" && !countryInfo)) return;
    if (country !== "IN" && !level) return;
    const controller = new AbortController();
    const url = country === "IN" ? `${indiaBase}/states` : `${adminBase}/${country.toLowerCase()}/${level}.json`;
    void json(url, controller.signal).then((value) => setStatesResult({ key: statesKey, items: parseLocations(value, country === "IN" ? "india" : "world") })).catch(() => { if (!controller.signal.aborted) setStatesResult({ key: statesKey, items: [], error: "Could not load states or regions for this country." }); });
    return () => controller.abort();
  }, [country, countryInfo, level, statesKey]);
  const states = statesResult.key === statesKey ? statesResult.items : [];
  const state = states.find((item) => item.id === stateId);
  const districtsKey = `${country}:${stateId}:${state?.slug ?? ""}:${retry}`;
  useEffect(() => {
    if (!country || !stateId || !state) return;
    if (country !== "IN" && (!level || !state.slug)) return;
    const controller = new AbortController();
    const url = country === "IN" ? `${indiaBase}/districts?state=${encodeURIComponent(stateId)}` : `${adminBase}/${country.toLowerCase()}/${level}/${state.slug}.json`;
    void json(url, controller.signal).then((value) => setDistrictsResult({ key: districtsKey, items: parseLocations(value, country === "IN" ? "india" : "world", country !== "IN") })).catch(() => { if (!controller.signal.aborted) setDistrictsResult({ key: districtsKey, items: [], error: "Could not load districts or the next administrative level." }); });
    return () => controller.abort();
  }, [country, stateId, state, level, districtsKey]);
  const countriesLoading = countriesResult.key !== countriesKey;
  const statesLoading = Boolean(country && ((country !== "IN" && countriesLoading) || (country === "IN" || level) && statesResult.key !== statesKey));
  const districtsLoading = Boolean(stateId && state && districtsResult.key !== districtsKey);
  return {
    countries,
    states,
    districts: districtsResult.key === districtsKey ? districtsResult.items : [],
    countriesLoading,
    statesLoading,
    districtsLoading,
    error: countriesResult.key === countriesKey && countriesResult.error || statesResult.key === statesKey && statesResult.error || districtsResult.key === districtsKey && districtsResult.error || (country && country !== "IN" && !countriesLoading && !countryInfo ? "This country is not available in the directory." : undefined),
    retry: () => setRetry((value) => value + 1),
  };
}
