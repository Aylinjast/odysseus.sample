import fa from "@/messages/fa.json";
import en from "@/messages/en.json";
import tr from "@/messages/tr.json";
import faExtra from "@/messages/fa.extra.json";
import enExtra from "@/messages/en.extra.json";
import trExtra from "@/messages/tr.extra.json";
import faOrganizations from "@/messages/fa.organizations.json";
import enOrganizations from "@/messages/en.organizations.json";
import trOrganizations from "@/messages/tr.organizations.json";
import faPhase3 from "@/messages/fa.phase3.json";
import enPhase3 from "@/messages/en.phase3.json";
import trPhase3 from "@/messages/tr.phase3.json";
import { resolveLocale } from "./config";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Deep-merges message modules. Later modules win on conflicting leaf keys.
export function deepMerge(...sources) {
  return sources.reduce((result, source) => {
    Object.keys(source).forEach((key) => {
      if (isPlainObject(source[key]) && isPlainObject(result[key])) {
        result[key] = deepMerge(result[key], source[key]);
      } else {
        result[key] = source[key];
      }
    });
    return result;
  }, {});
}

export const MESSAGES = {
  fa: deepMerge(fa, faExtra, faOrganizations, faPhase3),
  en: deepMerge(en, enExtra, enOrganizations, enPhase3),
  tr: deepMerge(en, enExtra, enOrganizations, enPhase3, tr, trExtra, trOrganizations, trPhase3),
};

export function getMessages(locale) {
  return MESSAGES[resolveLocale(locale)];
}
