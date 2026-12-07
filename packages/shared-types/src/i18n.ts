export type AppLocale = "en" | "hi";

export interface LabelText {
  en: string;
  hi: string;
}

export const LABELS = {
  // Home tiles (simple, everyday factory words)
  issueStock: { en: "Give Item", hi: "सामान दें" },
  receiveStock: { en: "Item Came In", hi: "सामान आया" },
  returnStock: { en: "Return Back", hi: "वापसी" },
  adjustStock: { en: "Damage / Fix", hi: "नुकसान / सुधार" },
  stockTake: { en: "Count Stock", hi: "गिनती करें" },
  productionOutput: { en: "Today Output", hi: "आज का उत्पादन" },
  balances: { en: "Stock Left", hi: "बचा स्टॉक" },
  lowStock: { en: "Low Stock", hi: "कम स्टॉक" },
  approvals: { en: "Approvals", hi: "मंज़ूरी" },
  notifications: { en: "Alerts", hi: "सूचनाएँ" },
  myHistory: { en: "My Items", hi: "मेरा सामान" },
  needsAttention: { en: "Sync Errors", hi: "सिंक समस्या" },
  reports: { en: "Owner Reports", hi: "रिपोर्ट्स" },

  // Flow steps
  stepScanOrPickItem: { en: "1. Scan QR or Tap Item", hi: "1. QR स्कैन करें या सामान चुनें" },
  stepPickQty: { en: "2. How Many?", hi: "2. कितना?" },
  stepPickPersonOrLine: { en: "3. Who / Which Machine?", hi: "3. किसे / किस मशीन को?" },
  stepPickVendor: { en: "3. From Which Vendor?", hi: "3. किस सप्लायर से?" },
  confirmDone: { en: "CONFIRM & SAVE", hi: "पक्का करें और सेव करें" },
  savedOffline: { en: "Saved on phone! Will sync when internet comes.", hi: "फ़ोन में सेव हो गया! नेट आने पर अपने आप सिंक होगा।" },
  savedOnline: { en: "Saved!", hi: "सेव हो गया!" },

  // Status
  online: { en: "Online", hi: "ऑनलाइन" },
  offline: { en: "Offline Mode", hi: "ऑफ़लाइन मोड" },
  syncNow: { en: "Sync Now", hi: "अभी सिंक करें" },
  pendingSync: { en: "waiting to sync", hi: "सिंक बाकी" },
  allSynced: { en: "All Synced", hi: "सब सिंक है" },

  // MPIN
  enterMpin: { en: "Enter 4-Digit PIN", hi: "4 अंकों का पिन डालें" },
  setMpin: { en: "Set Quick 4-Digit PIN (works offline)", hi: "4 अंकों का पिन बनाएं (बिना नेट खुलेगा)" },
  confirmMpin: { en: "Enter PIN Again", hi: "पिन दोबारा डालें" },
  wrongMpin: { en: "Wrong PIN, try again", hi: "गलत पिन, फिर कोशिश करें" },
  usePasswordInstead: { en: "Use Password Login", hi: "पासवर्ड से लॉगिन करें" },
} as const;

export function t(key: keyof typeof LABELS, locale: AppLocale): string {
  return LABELS[key][locale];
}