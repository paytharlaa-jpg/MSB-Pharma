# MSB PHARMACHEM Business Portal — User Guide (A to Z)

This guide explains how to use the website and the business portal, step by step.

- **Website (for customers):** the public site — products, enquiry form, company pages.
- **Portal (for staff):** the dashboard at `/login` — enquiries, products, stock, purchases, sales documents and reports.

---

## 1. Getting started

### 1.1 Sign in
1. Open the website and click **Admin Login** (in the footer), or go to `/login`.
2. Enter your email and password, then click **Sign in**.
3. Forgot your password? Click **Forgot password** on the login page and follow the email link.

### 1.2 The screen
- **Left menu (sidebar):** every screen you are allowed to open. Employees only see the screens the admin gave them.
- **Top bar:** page name, **notification bell** (new enquiries, leads assigned to you) and your name / role.
- **On a phone:** tap the **☰** button (top right) to open the menu. Wide tables can be swiped sideways — a fade on the edge and a "Swipe the table sideways" badge show when there is more to see.

### 1.3 Who can do what
| Role | Typical screens |
|---|---|
| **Super Admin** | Everything, including employees, company profile, audit logs and full downloads |
| **Sales** | Enquiries, products, customers, quotations, proformas, reports |
| **Accounts** | Customers, suppliers, purchase orders, invoices, export invoices, sales returns, reports |
| **Inventory / Warehouse** | Products, stock, GRN, delivery challans |
| **Purchases / Procurement** | Products, stock, suppliers, purchase orders, GRN, reports |
| **Other (view only)** | Only the screens the admin ticks; cannot add, edit or delete |

The admin can change any employee's screens (see section 14).

---

## 2. Dashboard
The first screen after login: new enquiries, goods receipts, billing this year, outstanding payments, a 6-month billing chart and receivables. Click a tile to open that screen.

---

## 3. Enquiries & Leads

### 3.1 Where enquiries come from
- **Website:** customers fill the Contact / Request Quote form. The admin gets a notification.
- **Manual:** click **Add Enquiry** for enquiries received by phone, email, WhatsApp, visit or exhibition.
- **Bulk upload:** click **Bulk Upload**, download the template, fill it, upload, check the preview and import.

### 3.2 Working on a lead
1. Click an enquiry to open it.
2. **Assigned to:** choose the employee. They get a bell notification "Lead assigned to you".
3. Change the **status** (New → In Progress → Awaiting Customer → Quotation Sent → Won / Lost / Closed) and add **notes**.
4. Use **Export Excel** or **Export CSV** for the leads list.

---

## 4. Product Master

### 4.1 Categories
Click **Categories** to add, rename or delete categories (APIs, Intermediates, Excipients, Impurities, Specialty Chemicals, Pellets, Veterinary API's …). When deleting, choose where its products should move.

### 4.2 Add / edit a product
1. Click **Add New Product** (or the edit icon on a product).
2. Fill name, category, grade, CAS no., therapeutic use, DMF, unit, minimum stock.
3. **Show on Public Website:** tick to list it on the public products page.
4. Click **Create Product** / **Update Product Details**.

### 4.3 Update stock from the product (Edit window)
In the **Stock** section at the bottom of the Edit window:
1. Pick a **batch**, or **+ New batch** to add stock in a new batch (with mfg / expiry dates).
2. Choose **Add stock**, **Remove stock** or **Set exact quantity** (after a physical count).
3. Enter the quantity and a reason, then click **Update Stock**. It is saved at once and shows in the Stock Ledger.

### 4.4 Bulk upload / download
- **Bulk Upload:** upload the template or a sheet per category. The category must match an existing category (name, sheet name or a title above the table). Or choose **Put all products into: [category]** to send the whole file to one category. Click **Check file**, review, then **Import**.
- **Download List:** the full product list in Excel.

### 4.5 The four boxes at the top
| Box | Meaning |
|---|---|
| **Total Products** | All products in the master, including switched-off ones |
| **Active Catalog** | Products that are active (usable in documents / website). Total − Active = switched-off products |
| **Under Min Stock** | Products whose stock is at or below their minimum stock |
| **Tracked Batches** | Number of stock batches recorded |

---

## 5. Inventory & Stock

| Tab | What it shows |
|---|---|
| **Product Stock Overview** | Stock per product, low-stock alerts |
| **Batches Directory** | Every batch with quantity, expiry, location |
| **Stock Adjustments Audit** | Manual stock changes |
| **Stock Ledger** | Opening, Receipts, Dispatches, Adjustments, Closing for any date range (also in the sidebar). Click a product for each movement. **Download Ledger** for Excel |
| **Purchase Requirement** | Required qty = Accepted quotation qty − Closing stock − Open PO qty. **Download** for Excel |

**Stock moves by itself:** GRN accepted quantity → stock IN; tax invoice and export invoice → stock OUT; sales return marked "Accept & restock" → stock IN. Pick products from the master list so stock can be matched.

---

## 6. Customers & Suppliers
- **Add / edit:** company name, contact, phone, email, address, city, state, country, GSTIN, PAN, sales person (customers) or licence no. (suppliers).
- **Block / Release:** a blocked party cannot be used on new documents.
- **Bulk Upload:** from the Excel template; existing names are skipped.
- **Download Master:** full list in Excel (Super Admin only).

---

## 7. Quotations
1. Click **New Quotation** and choose the customer (place of supply fills in by itself).
2. Add products from the master; grade and CAS fill in. Enter quantity, rate and GST %.
3. Add freight, payment / delivery terms and remarks. Leave Terms empty to use the standard terms.
4. Click **Create Quotation**. Number format: `MSB/QTN/26-27/001`.
5. Use **View / Download PDF** (printed with sales@msbpharmachem.com).
6. Change status as the customer replies: Sent, Accepted, Rejected, Expired.
7. **Issue Proforma** turns it into a Proforma Invoice.

---

## 8. Proforma Invoices
- Created from a quotation (everything fills in) or with **New Proforma**.
- Number format: `MSB/PI/2026-27/001`. PDF in the client format. **Download Register** for Excel.

---

## 9. Purchase Orders
1. **New PO** → choose supplier, supplier quotation ref., required delivery date, delivery and payment terms.
2. Add materials, quantity, rate and GST. Telangana suppliers get CGST + SGST, others IGST.
3. **Create PO**. Number format: `MSB/PO/2026-27/001`. PDF printed with the purchases email.
4. **Payments** (wallet icon): record each payment (amount, date, mode, UTR). The PO shows Paid, Due, Due Date and **Overdue**.
5. **PO vs GRN** (check icon): ordered vs received quantity, received value, balance and GRN remarks.
6. **Required Products:** shows what must be bought and can create a PO for it in one click.
7. **Purchase Register:** Excel download of all POs with payments and GRN status.

---

## 10. Goods Receipt (GRN)
1. **New GRN** → choose **Against Purchase Order** (fills supplier and pending items).
2. Enter batch, mfg / expiry, received, accepted and rejected quantities, QC checklist and remarks.
3. Save. Accepted quantity goes into stock and the PO status updates (Partly Received / Completed). A GRN PDF downloads.

---

## 11. Tax Invoices & Payments
1. **New Invoice** → customer, GSTIN, place of supply, items (HSN, batch, quantity, rate, GST).
2. Number format: `MSB/D/26-27/001`. The PDF always prints the full Terms & Conditions.
3. **Record Payment** to track received amounts and the outstanding balance.
4. Stock goes out automatically for product lines.

---

## 12. Delivery Challans
1. **Create Delivery Challan**.
2. **Against Tax Invoice (optional):** choose the invoice — customer, delivery address, vehicle and items fill in from it.
3. Check batches and quantities, fill vehicle, driver, transporter and LR number.
4. Save, then download the PDF. When linked to an invoice, the PDF shows an **Against Tax Invoice** strip: invoice no. & date, buyer PO ref., e-way bill, place of supply and invoice value.

---

## 13. Export Invoice & Packing List, Sales Returns

### 13.1 Export Invoice & Packing List
1. **New Export Invoice** → consignee, buyer, ports, Incoterms, currency, freight, insurance.
2. Add products with batch, mfg / expiry, packages, net / tare / gross weight and rate.
3. **Create Both Documents** → Export Invoice `MSB/E/26-27/001` and Packing List `MSB/PL/2026-27/001`.
4. In the list, use **Invoice** and **Packing List** links to view or download each PDF.

### 13.2 Sales Returns
1. **New Sales Return** → choose the original tax invoice (customer and items fill in).
2. Enter returned quantities, reasons, QC disposition and resolution (credit note, replacement, refund …).
3. Number format: `MSB/SR/2026-27/001`. "Accept & restock" puts the goods back into stock.

---

## 14. Employees & Settings (Super Admin)

### 14.1 Add an employee
1. **Employee & Settings → Add Employee**.
2. Name, login email, temporary password, role, designation.
3. Employee details: contact numbers, address, Aadhaar (12 digits), PAN (ABCDE1234F), bank, IFSC (HDFC0001234), joining date.
4. Tick **Screens this person can open**. If something is wrong, the reason shows next to the Save button.

### 14.2 When an employee leaves
Click **Employee left / hand over email** → enter the last working date. Optionally create the successor: the leaver's email moves to the new person with their joining date.

### 14.3 Company Profile
Phone, emails, GSTIN, PAN, IEC, drug licence, bank details, LUT / ARN and the terms printed on each document. Changes apply to all new PDFs.

---

## 15. Reports & Downloads
**Reports & Exports** has the GST Sales Register, enquiries, GRN, payments, outstanding, plus Excel registers for Purchase, Quotation, Proforma, Export Invoice, Sales Return, Stock Ledger and Purchase Requirement. Choose the dates, then download.

---

## 16. Audit Logs (Super Admin)
Every login, create, edit, delete, payment and stock change is recorded with who did it and when.

---

## 17. Good habits
- Always pick products **from the list**, so stock and reports match.
- Link GRNs to their PO, and challans to their invoice.
- Record payments on the day they are made or received.
- Keep company profile and terms up to date before issuing documents.
- Each person uses their own login; sign out on shared computers.
