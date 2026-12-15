import React from "react";
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import Papa from "papaparse";

type DocumentRow = {
  reference: string;
  type: string;
  status: string;
  description: string | null;
  currency: string;
  amount: string | null;
  createdAt: Date;
};

type ReceiptData = DocumentRow & {
  sources: Array<{ type: string; name: string }>;
  destinations: Array<{ type: string; name: string }>;
  postedAt: Date | null;
};

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 10, color: "#17211b" },
  title: { fontSize: 20, marginBottom: 20, fontWeight: 700 },
  section: { marginBottom: 12 },
  label: { fontSize: 9, color: "#66756c", marginBottom: 3 },
  value: { fontSize: 11, marginBottom: 8 },
  row: { flexDirection: "row", borderBottomWidth: 1, borderColor: "#dfe5e1", paddingVertical: 6 },
  rowLabel: { width: 120, color: "#66756c" },
  rowValue: { flex: 1 },
});

const receiptDocument = (receipt: ReceiptData) =>
  React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: "A4", style: styles.page },
      React.createElement(Text, { style: styles.title }, "PaySplit Transaction Receipt"),
      React.createElement(View, { style: styles.section },
        React.createElement(Text, { style: styles.label }, "REFERENCE"),
        React.createElement(Text, { style: styles.value }, receipt.reference),
        React.createElement(Text, { style: styles.label }, "STATUS"),
        React.createElement(Text, { style: styles.value }, receipt.status),
      ),
      React.createElement(View, { style: styles.row },
        React.createElement(Text, { style: styles.rowLabel }, "Amount"),
        React.createElement(Text, { style: styles.rowValue }, `${receipt.currency} ${receipt.amount ?? "0.00"}`),
      ),
      React.createElement(View, { style: styles.row },
        React.createElement(Text, { style: styles.rowLabel }, "Type"),
        React.createElement(Text, { style: styles.rowValue }, receipt.type),
      ),
      React.createElement(View, { style: styles.row },
        React.createElement(Text, { style: styles.rowLabel }, "Date"),
        React.createElement(Text, { style: styles.rowValue }, receipt.postedAt?.toISOString() ?? receipt.createdAt.toISOString()),
      ),
      React.createElement(View, { style: styles.row },
        React.createElement(Text, { style: styles.rowLabel }, "Description"),
        React.createElement(Text, { style: styles.rowValue }, receipt.description ?? "PaySplit transaction"),
      ),
      React.createElement(View, { style: styles.row },
        React.createElement(Text, { style: styles.rowLabel }, "Source"),
        React.createElement(Text, { style: styles.rowValue }, receipt.sources.map((item) => item.name).join(", ") || "PaySplit"),
      ),
      React.createElement(View, { style: styles.row },
        React.createElement(Text, { style: styles.rowLabel }, "Destination"),
        React.createElement(Text, { style: styles.rowValue }, receipt.destinations.map((item) => item.name).join(", ") || "PaySplit"),
      ),
    ),
  );

export const generateReceiptPdf = (receipt: ReceiptData): Promise<Buffer> =>
  renderToBuffer(receiptDocument(receipt));

export const generateStatementCsv = (rows: DocumentRow[]): string =>
  Papa.unparse({
    fields: ["date", "reference", "type", "status", "description", "currency", "amount"],
    data: rows.map((row) => [
      row.createdAt.toISOString(),
      row.reference,
      row.type,
      row.status,
      row.description ?? "",
      row.currency,
      row.amount ?? "",
    ]),
  });

const statementDocument = (rows: DocumentRow[]) =>
  React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: "A4", style: styles.page },
      React.createElement(Text, { style: styles.title }, "PaySplit Account Statement"),
      ...rows.map((row) =>
        React.createElement(View, { style: styles.row, key: row.reference },
          React.createElement(Text, { style: styles.rowLabel }, row.createdAt.toISOString().slice(0, 10)),
          React.createElement(Text, { style: { flex: 1 } }, `${row.reference} | ${row.type} | ${row.status} | ${row.currency} ${row.amount ?? "0.00"}`),
        ),
      ),
      rows.length === 0
        ? React.createElement(Text, { style: styles.value }, "No transactions for the selected period.")
        : null,
    ),
  );

export const generateStatementPdf = (rows: DocumentRow[]): Promise<Buffer> =>
  renderToBuffer(statementDocument(rows));
