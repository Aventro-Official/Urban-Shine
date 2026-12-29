import { localDatabase } from "@/integrations/local/client";

const BACKUP_TABLES = ["chemical_prices","customers","formulations","invoices","orders","packing_materials","product_prices","settings","store_products","_assets"];

/** Download local business data and uploaded assets as one JSON backup. */
export async function downloadLocalBackup() {
  const tables = await localDatabase.exportAll();
  const blob = new Blob([JSON.stringify({
    app: "Urban-Shine",
    version: 2,
    exportedAt: new Date().toISOString(),
    tables,
  }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `urban-shine-backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Validate a backup before replacing local records and assets. */
export async function importLocalBackup(file: File) {
  const parsed = JSON.parse(await file.text());
  if (parsed?.app !== "Urban-Shine" || ![1,2].includes(parsed.version) || !parsed.tables || typeof parsed.tables !== "object" || Array.isArray(parsed.tables)) {
    throw new Error("This is not a valid Urban-Shine backup file.");
  }
  const tables = parsed.tables as Record<string, unknown>;
  for (const table of Object.keys(tables)) {
    if (!BACKUP_TABLES.includes(table)) throw new Error(`Unsupported table in backup: ${table}`);
    if (!Array.isArray(tables[table])) throw new Error(`Invalid data for table: ${table}`);
    for (const row of tables[table] as any[]) {
      if (!row || typeof row !== "object" || Array.isArray(row) || typeof row.id !== "string") {
        throw new Error(`Invalid record in table: ${table}`);
      }
    }
  }
  // Replace each included table, rather than merging and leaving stale records.
  for (const table of BACKUP_TABLES) {
    if (table === "_assets" && parsed.version === 1) continue;
    if (Object.prototype.hasOwnProperty.call(tables, table)) {
      await localDatabase.importTable(table, tables[table] as Record<string, any>[]);
    }
  }
}
