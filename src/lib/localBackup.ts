import { localDatabase } from "@/integrations/local/client";

/** Download a complete local data backup as JSON. */
export async function downloadLocalBackup() {
  const data = await localDatabase.exportAll();
  const blob = new Blob([JSON.stringify({ app: "Urban-Shine", version: 1, exportedAt: new Date().toISOString(), tables: data }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `urban-shine-backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Import a previously exported JSON backup into the local database. */
export async function importLocalBackup(file: File) {
  const parsed = JSON.parse(await file.text());
  if (parsed?.app !== "Urban-Shine" || !parsed.tables || typeof parsed.tables !== "object") {
    throw new Error("This is not a valid Urban-Shine backup file.");
  }
  for (const [table, rows] of Object.entries(parsed.tables)) {
    if (!Array.isArray(rows)) throw new Error(`Invalid data for table: ${table}`);
    await localDatabase.importTable(table, rows as Record<string, any>[]);
  }
}
