/* ============================================================
   SEED — demo data for modules added in v2 (CRM, finance, inventory,
   HR extensions). Deterministic (seeded PRNG) and relative to the
   current date so follow-ups / overdue items always look current.
   Everything here is DEMO DATA — replace with API calls (see
   docs/DEV_HANDOFF.md) when the backend is ready.
   ============================================================ */

export const SEED_VERSION = 5;

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(20261126);
const pick = a => a[Math.floor(R() * a.length)];
const between = (a, b) => a + Math.floor(R() * (b - a + 1));
const weighted = pairs => { const tot = pairs.reduce((s, p) => s + p[1], 0); let x = R() * tot; for (const [v, w] of pairs) { if ((x -= w) <= 0) return v; } return pairs[0][0]; };
const DAY = 864e5;
const today0 = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const iso = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const daysAgo = n => new Date(today0().getTime() - n * DAY);
const at = (d, h, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x.toISOString(); };
const round = (v, step = 1000) => Math.round(v / step) * step;

export const LEAD_SOURCES = ['Website', 'Google Ads', 'Social Media', 'Referral', 'Cold Calling', 'Email Campaign', 'Walk-in', 'Partner', 'Other'];
export const LEAD_STAGES = ['New', 'Contacted', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'];
export const SALES_REPS = ['Neha Singh', 'Amit Desai', 'Rohan Kapoor', 'Sneha Pillai', 'Karan Malhotra'];
export const LOST_REASONS = ['Price too high', 'Chose a competitor', 'No budget this year', 'Requirement postponed', 'No response after follow-ups', 'Not a fit for our products'];
export const EXPENSE_CATEGORIES = ['Rent & Facilities', 'Utilities', 'Travel & Conveyance', 'Freight & Logistics', 'Marketing & Ads', 'Office Supplies', 'Repairs & Maintenance', 'Software & IT', 'Professional Fees', 'Staff Welfare'];

const COMPANIES = ['Shree Ganesh Polymers', 'Kaveri Agro Foods', 'Deccan Auto Components', 'Sahyadri Pharma', 'Narmada Textiles', 'Vrindavan Dairy', 'Konkan Marine Exports', 'Aravali Cement Works', 'Malabar Spices Co.', 'Nilgiri Tea Estates', 'Ganga Steel Fabricators', 'Indus Water Systems', 'Rajputana Ceramics', 'Coromandel Chemicals', 'Satpura Power Tech', 'Vindhya Packaging', 'Thar Solar Solutions', 'Brahmaputra Logistics', 'Mahanadi Paper Mills', 'Yamuna Engineering', 'Western Ghats Builders', 'Peacock Plastics', 'Banyan Infra Projects', 'Tulsi Ayurvedic Labs', 'Chakan Precision Tools', 'Bhima Foundry', 'Krishna Cold Storage', 'Silverline Elevators', 'Pinnacle Hydraulics', 'Monsoon Beverages', 'Everest Forgings', 'Sunrise Auto Parts', 'BlueRiver Aquaculture', 'Cauvery Textile Mills', 'Ashoka Rubber Works', 'Gir Organic Foods', 'Sabarmati Dyes', 'Hampi Granite Exports', 'Kutch Salt & Allied', 'Meghdoot Pharma', 'Neelkanth Fabrics', 'Pragati Agro Machinery'];
const FIRST = ['Aarav', 'Vivaan', 'Aditya', 'Ishaan', 'Kabir', 'Rohit', 'Sanjay', 'Prakash', 'Deepak', 'Harish', 'Manish', 'Rakesh', 'Ananya', 'Diya', 'Kavya', 'Meera', 'Pooja', 'Ritu', 'Shalini', 'Swati', 'Lakshmi', 'Farhan', 'Imran', 'Gurpreet', 'Joseph', 'Venkat', 'Suresh', 'Nitin', 'Asha', 'Bhavna'];
const LAST = ['Sharma', 'Patil', 'Kulkarni', 'Iyer', 'Reddy', 'Nair', 'Gupta', 'Joshi', 'Deshmukh', 'Shah', 'Mehta', 'Rao', 'Khan', 'Fernandes', 'Banerjee', 'Chopra', 'Pillai', 'Verma', 'Bhatt', 'Gill'];
const TITLES = ['Purchase Head', 'Plant Manager', 'Director', 'Procurement Manager', 'Maintenance Head', 'Managing Director', 'Operations Manager', 'Owner', 'Projects Lead', 'GM — Engineering'];
const INDUSTRIES = ['Manufacturing', 'Pharma', 'Food Processing', 'Textiles', 'Infrastructure', 'Energy', 'Hospitality', 'Healthcare', 'Chemicals', 'Automotive'];
const CITIES = ['Pune', 'Mumbai', 'Nashik', 'Aurangabad', 'Bengaluru', 'Chennai', 'Ahmedabad', 'Hyderabad', 'Indore', 'Coimbatore', 'Nagpur', 'Vadodara'];
const NEED = ['Pump Assembly A × 12 units', 'Motor Frame B — annual contract', 'Brackets for conveyor line', 'Control Panel CP-2 replacement', 'AMC for 18 pumps', 'Valve Body E × 40', 'Installation of new pumping station', 'Spare motors for 3 plants', 'Copper winding job work', 'Turnkey pump room upgrade'];
const NEXT_ACTIONS = ['Call to confirm requirement', 'Send revised quotation', 'Site visit for measurement', 'Share product catalogue', 'Negotiate payment terms', 'Demo at our plant', 'Follow up on PO status', 'Send technical datasheet'];

/* Source quality → affects how far leads get (makes the insights real) */
const SOURCE_BIAS = { 'Referral': 1.5, 'Partner': 1.35, 'Website': 1.1, 'Walk-in': 1.05, 'Email Campaign': 0.95, 'Google Ads': 0.9, 'Other': 0.85, 'Social Media': 0.7, 'Cold Calling': 0.6 };
const REP_BIAS = { 'Neha Singh': 1.35, 'Amit Desai': 1.1, 'Rohan Kapoor': 0.95, 'Sneha Pillai': 1.2, 'Karan Malhotra': 0.75 };

function activityText(type, stage, need) {
  const T = {
    call: [['Discovery call', `Discussed requirement: ${need}. Decision expected this quarter.`], ['Follow-up call', 'Customer asked for delivery timelines and warranty terms.'], ['Call — no answer', 'Did not connect. Will retry tomorrow.'], ['Call with purchase team', 'Shared indicative pricing; they are comparing two vendors.']],
    email: [['Sent company profile', 'Shared brochure and reference list of installations.'], ['Sent quotation', 'Quotation shared with GST breakup and 30-day validity.'], ['Email received', 'Requested revised price for higher quantity.'], ['Sent technical datasheet', 'Datasheet and performance curves shared.']],
    meeting: [['Site visit', 'Visited plant, measured pump room, noted 3 existing units to replace.'], ['Product demo', 'Live demo at our Pune facility for maintenance team.'], ['Negotiation meeting', 'Discussed 4% discount against advance payment.']],
    whatsapp: [['WhatsApp message', 'Shared photos of installation at a nearby plant.'], ['WhatsApp message', 'Customer confirmed availability for site visit.']],
    note: [['Note', 'Budget approval pending with MD. Strong technical fit.'], ['Note', 'Competitor quote is ~6% lower; we lead on service.']],
  };
  return pick(T[type]);
}

export function seed(db) {
  if (db._seedVersion === SEED_VERSION) return;
  const T0 = today0();

  /* ---------------- EMPLOYEES (extend) ---------------- */
  const moreEmp = [
    { id: 'E-006', name: 'Amit Desai', dept: 'Sales', designation: 'Sr. Sales Executive', joined: '2021-06-14', status: 'Active', email: 'amit@acme.com', ctc: 840000 },
    { id: 'E-007', name: 'Rohan Kapoor', dept: 'Sales', designation: 'Sales Executive', joined: '2023-03-01', status: 'Active', email: 'rohan@acme.com', ctc: 620000 },
    { id: 'E-008', name: 'Sneha Pillai', dept: 'Sales', designation: 'Key Account Manager', joined: '2022-01-10', status: 'Active', email: 'sneha@acme.com', ctc: 960000 },
    { id: 'E-009', name: 'Karan Malhotra', dept: 'Sales', designation: 'Inside Sales Executive', joined: '2024-07-22', status: 'Active', email: 'karan@acme.com', ctc: 480000 },
    { id: 'E-010', name: 'Priya Nair', dept: 'Production', designation: 'Production Manager', joined: '2018-11-05', status: 'Active', email: 'priya@acme.com', ctc: 1500000 },
    { id: 'E-011', name: 'Vikram Rao', dept: 'Purchase', designation: 'Purchase Manager', joined: '2019-08-19', status: 'Active', email: 'vikram@acme.com', ctc: 1320000 },
    { id: 'E-012', name: 'Suresh Kumar', dept: 'Warehouse', designation: 'Warehouse Manager', joined: '2020-02-03', status: 'Active', email: 'suresh@acme.com', ctc: 840000 },
    { id: 'E-013', name: 'Kavita Iyer', dept: 'HR', designation: 'HR Manager', joined: '2019-05-27', status: 'Active', email: 'kavita@acme.com', ctc: 1200000 },
    { id: 'E-014', name: 'Anita Sharma', dept: 'Finance', designation: 'Chief Financial Officer', joined: '2017-09-01', status: 'Active', email: 'anita@acme.com', ctc: 3600000 },
    { id: 'E-015', name: 'Deepak Patil', dept: 'Quality', designation: 'QC Inspector', joined: '2022-12-12', status: 'Active', email: 'deepak@acme.com', ctc: 540000 },
    { id: 'E-016', name: 'Farhan Shaikh', dept: 'IT', designation: 'IT Administrator', joined: '2021-10-04', status: 'Active', email: 'farhan@acme.com', ctc: 780000 },
    { id: 'E-017', name: 'Lakshmi Reddy', dept: 'Finance', designation: 'Accounts Executive', joined: '2024-01-15', status: 'Probation', email: 'lakshmi@acme.com', ctc: 420000 },
  ];
  moreEmp.forEach(e => { if (!db.employees.find(x => x.id === e.id)) db.employees.push(e); });
  const MGR = { Production: 'Priya Nair', Sales: 'Neha Singh', Finance: 'Anita Sharma', HR: 'Kavita Iyer', Purchase: 'Vikram Rao', Warehouse: 'Suresh Kumar', Quality: 'Priya Nair', IT: 'Anita Sharma' };
  db.employees.forEach((e, i) => {
    e.phone = e.phone || `+91 98${String(220000 + i * 7311).slice(0, 3)} ${String(40000 + i * 1373).slice(0, 5)}`;
    e.location = e.location || (['Production', 'Quality', 'Warehouse'].includes(e.dept) ? 'Chakan Plant' : 'Pune HQ');
    e.manager = e.manager || (MGR[e.dept] === e.name ? 'Rahul Mehta' : MGR[e.dept] || 'Rahul Mehta');
    e.type = e.type || 'Full-time';
  });

  db.departments = [
    { id: 'DEP-PRD', name: 'Production', head: 'Priya Nair', location: 'Chakan Plant', budget: 42000000 },
    { id: 'DEP-SAL', name: 'Sales', head: 'Neha Singh', location: 'Pune HQ', budget: 18000000 },
    { id: 'DEP-FIN', name: 'Finance', head: 'Anita Sharma', location: 'Pune HQ', budget: 9000000 },
    { id: 'DEP-HR', name: 'HR', head: 'Kavita Iyer', location: 'Pune HQ', budget: 6000000 },
    { id: 'DEP-PUR', name: 'Purchase', head: 'Vikram Rao', location: 'Pune HQ', budget: 5000000 },
    { id: 'DEP-WH', name: 'Warehouse', head: 'Suresh Kumar', location: 'Chakan Plant', budget: 7000000 },
    { id: 'DEP-QC', name: 'Quality', head: 'Deepak Patil', location: 'Chakan Plant', budget: 4000000 },
    { id: 'DEP-IT', name: 'IT', head: 'Farhan Shaikh', location: 'Pune HQ', budget: 3500000 },
  ];

  /* Attendance for today, all employees */
  db.attendance = db.employees.map((e, i) => {
    const status = e.status === 'On Leave' ? 'On Leave' : weighted([['Present', 78], ['Late', 10], ['Absent', 5], ['Half Day', 4], ['On Leave', 3]]);
    const inH = status === 'Late' ? between(9, 10) : 9, inM = status === 'Late' ? between(20, 55) : between(0, 9);
    const work = ['Absent', 'On Leave'].includes(status);
    const hrs = work ? 0 : status === 'Half Day' ? 4.5 : +(8.5 + R() * 1.2).toFixed(1);
    return { id: `AT-${String(i + 1).padStart(3, '0')}`, empId: e.id, name: e.name, dept: e.dept, date: iso(T0), in: work ? '—' : `${String(inH).padStart(2, '0')}:${String(inM).padStart(2, '0')}`, out: work ? '—' : status === 'Half Day' ? '13:45' : `${18 + (R() > .7 ? 1 : 0)}:${String(between(0, 50)).padStart(2, '0')}`, hrs, ot: hrs > 9.2 ? +(hrs - 9).toFixed(1) : 0, status };
  });
  db.leaveRequests.forEach(l => { l.appliedOn = l.appliedOn || iso(daysAgo(between(3, 12))); });

  /* ---------------- CUSTOMERS (extend) ---------------- */
  const moreCust = [
    ['CU-005', 'Orbit Pumps Pvt Ltd', 'Harish Rao', 'Pune', 'Manufacturing'],
    ['CU-006', 'Saffron Hotels Group', 'Meera Shah', 'Mumbai', 'Hospitality'],
    ['CU-007', 'Godavari Sugar Mills', 'Prakash Patil', 'Nashik', 'Food Processing'],
    ['CU-008', 'Lotus Multispeciality Hospital', 'Dr. Asha Iyer', 'Bengaluru', 'Healthcare'],
    ['CU-009', 'Konark Steel Tubes', 'Venkat Reddy', 'Hyderabad', 'Manufacturing'],
    ['CU-010', 'Tapti Irrigation Systems', 'Nitin Deshmukh', 'Aurangabad', 'Infrastructure'],
  ];
  moreCust.forEach(([id, name, contact, city, industry], i) => {
    if (db.customers.find(c => c.id === id)) return;
    db.customers.push({ id, name, contact, phone: `+91 97${300 + i * 11} ${51200 + i * 977}`, email: `${contact.split(' ').pop().toLowerCase()}@${name.split(' ')[0].toLowerCase()}.in`, revenue: round(2500000 + R() * 9000000, 10000), outstanding: round(R() * 1200000, 1000), orders: between(6, 40), avgPaymentDays: between(18, 48), creditLimit: 3000000, gst: `27AAAC${String.fromCharCode(65 + i)}${4400 + i}F1Z${i}`, status: 'Active', city, industry, since: iso(daysAgo(between(40, 700))) });
  });
  const CITY0 = { 'CU-001': ['Pune', 'Manufacturing'], 'CU-002': ['Mumbai', 'Manufacturing'], 'CU-003': ['Nashik', 'Infrastructure'], 'CU-004': ['Ahmedabad', 'Pharma'] };
  db.customers.forEach(c => { if (!c.city) { c.city = CITY0[c.id]?.[0] || 'Pune'; c.industry = CITY0[c.id]?.[1] || 'Manufacturing'; c.since = c.since || '2021-04-01'; } c.owner = c.owner || pick(SALES_REPS); });

  /* ---------------- CAMPAIGNS ---------------- */
  db.campaigns = [
    { id: 'CMP-01', name: 'Google Search — Industrial Pumps', channel: 'Google Ads', start: iso(daysAgo(150)), end: iso(daysAgo(-30)), budget: 300000, spend: 264000, status: 'Active' },
    { id: 'CMP-02', name: 'LinkedIn — Plant Heads West India', channel: 'Social Media', start: iso(daysAgo(120)), end: iso(daysAgo(10)), budget: 180000, spend: 176500, status: 'Completed' },
    { id: 'CMP-03', name: 'Festive Season Email Offer', channel: 'Email Campaign', start: iso(daysAgo(60)), end: iso(daysAgo(20)), budget: 40000, spend: 31000, status: 'Completed' },
    { id: 'CMP-04', name: 'Pune Industrial Expo 2026', channel: 'Walk-in', start: iso(daysAgo(95)), end: iso(daysAgo(92)), budget: 250000, spend: 238000, status: 'Completed' },
    { id: 'CMP-05', name: 'Dealer Partner Programme', channel: 'Partner', start: iso(daysAgo(200)), end: iso(daysAgo(-160)), budget: 150000, spend: 92000, status: 'Active' },
    { id: 'CMP-06', name: 'Website SEO & Content', channel: 'Website', start: iso(daysAgo(180)), end: iso(daysAgo(-180)), budget: 120000, spend: 84000, status: 'Active' },
  ];
  const campaignFor = src => db.campaigns.find(c => c.channel === src);

  /* ---------------- LEADS ---------------- */
  const leads = [];
  let n = 1000;
  const mkLead = (company, i, opts = {}) => {
    const src = opts.source || weighted([['Website', 18], ['Google Ads', 16], ['Referral', 13], ['Social Media', 10], ['Cold Calling', 10], ['Email Campaign', 9], ['Walk-in', 7], ['Partner', 11], ['Other', 6]]);
    const owner = opts.owner || pick(SALES_REPS);
    const q = SOURCE_BIAS[src] * REP_BIAS[owner];
    let stage = opts.stage;
    if (!stage) {
      const r = R() * 1.7 * q;
      stage = r < 0.35 ? 'New' : r < 0.6 ? 'Contacted' : r < 0.85 ? 'Qualified' : r < 1.05 ? 'Proposal' : r < 1.2 ? 'Negotiation' : 'Won';
      if (stage !== 'Won' && R() < 0.24 / q) stage = 'Lost';
    }
    const si = LEAD_STAGES.indexOf(stage);
    const reached = stage === 'Lost' ? between(0, 4) : si;
    const age = stage === 'New' ? between(0, 9) : stage === 'Won' || stage === 'Lost' ? between(25, 175) : between(8 + reached * 8, 40 + reached * 25);
    const created = daysAgo(age);
    const first = pick(FIRST), last = pick(LAST);
    const need = pick(NEED);
    const value = opts.value || round((1.5 + R() * R() * 40) * 100000, 5000);
    const camp = campaignFor(src);
    const L = {
      id: `L-${++n}`, name: opts.contact || `${first} ${last}`, company, title: pick(TITLES),
      email: `${(opts.contact || first).split(' ')[0].toLowerCase()}.${last.toLowerCase()}@${company.split(' ')[0].toLowerCase().replace(/[^a-z]/g, '')}.in`,
      phone: `+91 9${between(6, 9)}${between(100, 999)} ${between(10000, 99999)}`,
      city: pick(CITIES), industry: pick(INDUSTRIES), source: src, campaignId: camp && R() < 0.8 ? camp.id : '',
      stage, reached, owner, value, requirement: need, created: at(created, between(9, 17), between(0, 59)),
      priority: value > 1500000 ? 'High' : value > 500000 ? 'Medium' : 'Low',
      tags: [], lostReason: stage === 'Lost' ? pick(LOST_REASONS) : '', customerId: opts.customerId || '',
      closedOn: ['Won', 'Lost'].includes(stage) ? iso(new Date(created.getTime() + between(10, Math.max(12, age - 2)) * DAY)) : '',
      expectedClose: !['Won', 'Lost'].includes(stage) ? iso(new Date(T0.getTime() + between(7, 75) * DAY)) : '',
      activities: [],
    };
    if (src === 'Referral') L.tags.push('Referral');
    if (value > 2000000) L.tags.push('Key account');
    // activities
    const count = stage === 'New' ? between(0, 1) : 1 + reached + between(0, 2);
    const span = Math.max(1, (['Won', 'Lost'].includes(stage) ? (new Date(L.closedOn) - created) / DAY : age));
    for (let k = 0; k < count; k++) {
      const type = k === 0 ? (src === 'Cold Calling' ? 'call' : 'email') : weighted([['call', 35], ['email', 25], ['meeting', reached >= 2 ? 20 : 4], ['whatsapp', 12], ['note', 8]]);
      const [subject, body] = activityText(type, stage, need);
      const when = new Date(created.getTime() + ((k + 1) / (count + 1)) * span * DAY);
      L.activities.push({ id: `ACT-${L.id.slice(2)}-${k + 1}`, type, subject, body, date: at(when, between(10, 18), between(0, 59)), by: owner, outcome: type === 'call' ? pick(['Connected', 'Connected', 'Left voicemail', 'No answer']) : '' });
    }
    if (stage === 'Won') L.activities.push({ id: `ACT-${L.id.slice(2)}-w`, type: 'status', subject: 'Marked as Won', body: 'Purchase order received.', date: at(L.closedOn, 16), by: owner });
    if (stage === 'Lost') L.activities.push({ id: `ACT-${L.id.slice(2)}-l`, type: 'status', subject: 'Marked as Lost', body: `Reason: ${L.lostReason}`, date: at(L.closedOn, 16), by: owner });
    L.activities.sort((a, b) => b.date.localeCompare(a.date));
    L.lastContact = L.activities[0]?.date || '';
    return L;
  };
  // Existing v1 deals become pipeline opportunities on existing customers
  const stageMap = { 'Qualified': 'Qualified', 'Proposal': 'Proposal', 'Contacted': 'Contacted', 'Negotiation': 'Negotiation' };
  (db.deals || []).forEach(d => {
    const c = db.customers.find(x => x.id === d.customerId);
    const L = mkLead(c?.name || d.title.split(' · ')[0], 0, { stage: stageMap[d.stage] || 'Qualified', owner: d.owner, value: d.value, contact: c?.contact, customerId: d.customerId, source: 'Referral' });
    L.requirement = d.title.split(' · ')[1] || d.title; L.tags.push('Existing customer'); L.dealRef = d.id;
    leads.push(L);
  });
  COMPANIES.forEach((co, i) => leads.push(mkLead(co, i)));
  // Won leads link to customers (new ones map to the seeded extra customers)
  const wonNoCust = leads.filter(l => l.stage === 'Won' && !l.customerId);
  wonNoCust.forEach((l, i) => {
    const c = moreCust[i] ? db.customers.find(x => x.id === moreCust[i][0]) : null;
    if (c) { l.company = c.name; l.name = c.contact; l.customerId = c.id; l.city = c.city; l.industry = c.industry; }
  });
  db.leads = leads;

  /* ---------------- FOLLOW-UPS ---------------- */
  const fu = []; let f = 1000;
  leads.forEach(l => {
    if (['Won', 'Lost'].includes(l.stage)) return;
    const off = weighted([[-between(1, 6), 22], [0, 14], [between(1, 4), 34], [between(5, 15), 30]]);
    const type = weighted([['Call', 45], ['Meeting', 18], ['Email', 20], ['WhatsApp', 12], ['Task', 5]]);
    fu.push({ id: `FU-${++f}`, leadId: l.id, type, title: pick(NEXT_ACTIONS), due: at(new Date(T0.getTime() + off * DAY), between(10, 17), pick([0, 30])), owner: l.owner, done: false, note: '' });
  });
  // a few completed historical follow-ups for the calendar
  leads.slice(0, 18).forEach(l => fu.push({ id: `FU-${++f}`, leadId: l.id, type: 'Call', title: 'Introductory call', due: at(daysAgo(between(1, 20)), 11), owner: l.owner, done: true, doneOn: iso(daysAgo(between(1, 20))), note: 'Completed' }));
  db.followUps = fu;

  /* ---------------- CONTACTS ---------------- */
  const contacts = []; let ct = 1000;
  db.customers.forEach(c => contacts.push({ id: `CT-${++ct}`, name: c.contact, company: c.name, customerId: c.id, leadId: '', title: 'Primary contact', email: c.email, phone: c.phone, city: c.city, type: 'Customer' }));
  leads.filter(l => ['Qualified', 'Proposal', 'Negotiation'].includes(l.stage)).forEach(l => contacts.push({ id: `CT-${++ct}`, name: l.name, company: l.company, customerId: l.customerId, leadId: l.id, title: l.title, email: l.email, phone: l.phone, city: l.city, type: l.customerId ? 'Customer' : 'Prospect' }));
  db.contacts = contacts;

  /* ---------------- PRODUCTS / ITEMS (extend) ---------------- */
  const itemMeta = { 'IT-100': ['Raw Material', 'WH-CHK'], 'IT-205': ['Raw Material', 'WH-CHK'], 'IT-310': ['Component', 'WH-PUN'], 'IT-401': ['Component', 'WH-PUN'], 'IT-550': ['Raw Material', 'WH-CHK'] };
  db.items.forEach(it => { const m = itemMeta[it.code]; if (m) { it.type = it.type || m[0]; it.wh = it.wh || m[1]; } it.sellable = !!it.sellable; it.tax = it.tax ?? 18; it.status = it.status || 'Active'; it.hsn = it.hsn || '8413'; });
  const moreItems = [
    { code: 'FG-101', name: 'Pump Assembly A', category: 'Finished Good', type: 'Finished Good', uom: 'PCS', stock: 34, safety: 10, demand: 22, leadTime: 12, reorder: 15, rate: 31000, salePrice: 48000, wh: 'WH-PUN', sellable: true, hsn: '8413' },
    { code: 'FG-102', name: 'Motor Frame B', category: 'Finished Good', type: 'Finished Good', uom: 'PCS', stock: 140, safety: 60, demand: 95, leadTime: 8, reorder: 80, rate: 7800, salePrice: 12500, wh: 'WH-PUN', sellable: true, hsn: '8503' },
    { code: 'FG-103', name: 'Bracket C', category: 'Finished Good', type: 'Finished Good', uom: 'PCS', stock: 1150, safety: 400, demand: 600, leadTime: 5, reorder: 500, rate: 420, salePrice: 850, wh: 'WH-BLR', sellable: true, hsn: '7326' },
    { code: 'FG-104', name: 'Valve Body E', category: 'Finished Good', type: 'Finished Good', uom: 'PCS', stock: 18, safety: 25, demand: 40, leadTime: 10, reorder: 30, rate: 3900, salePrice: 6200, wh: 'WH-PUN', sellable: true, hsn: '8481' },
    { code: 'FG-105', name: 'Control Panel CP-2', category: 'Finished Good', type: 'Finished Good', uom: 'PCS', stock: 0, safety: 4, demand: 6, leadTime: 18, reorder: 5, rate: 24000, salePrice: 38500, wh: 'WH-PUN', sellable: true, hsn: '8537' },
    { code: 'IT-612', name: 'Hydraulic Seal Kit', category: 'Component', type: 'Component', uom: 'SET', stock: 260, safety: 120, demand: 150, leadTime: 14, reorder: 150, rate: 380, wh: 'WH-CHK', hsn: '4016' },
    { code: 'IT-720', name: 'Packaging Carton (Large)', category: 'Packaging', type: 'Packaging', uom: 'PCS', stock: 90, safety: 150, demand: 200, leadTime: 4, reorder: 200, rate: 65, wh: 'WH-CHK', hsn: '4819' },
    { code: 'IT-805', name: 'Epoxy Paint Grey', category: 'Consumable', type: 'Consumable', uom: 'LTR', stock: 75, safety: 40, demand: 60, leadTime: 6, reorder: 50, rate: 540, wh: 'WH-CHK', hsn: '3208' },
    { code: 'SV-201', name: 'Installation & Commissioning', category: 'Service', type: 'Service', uom: 'VISIT', stock: null, rate: 0, salePrice: 15000, wh: '', sellable: true, hsn: '9987' },
    { code: 'SV-202', name: 'Annual Maintenance Contract', category: 'Service', type: 'Service', uom: 'YEAR', stock: null, rate: 0, salePrice: 60000, wh: '', sellable: true, hsn: '9987' },
    { code: 'SV-203', name: 'On-site Breakdown Repair', category: 'Service', type: 'Service', uom: 'VISIT', stock: null, rate: 0, salePrice: 4500, wh: '', sellable: true, hsn: '9987' },
  ];
  moreItems.forEach(it => { if (!db.items.find(x => x.code === it.code)) db.items.push({ tax: 18, status: 'Active', value: (it.stock || 0) * it.rate, ...it }); });
  db.items.forEach(it => {
    if (it.stock == null) { it.stockByWh = {}; return; }
    if (!it.stockByWh) { it.stockByWh = { [it.wh || 'WH-PUN']: it.stock }; if (it.stock > 200 && it.wh === 'WH-CHK') { const t = Math.round(it.stock * 0.25); it.stockByWh = { 'WH-CHK': it.stock - t, 'WH-PUN': t }; } }
  });

  db.categories = [
    { id: 'CAT-RM', name: 'Raw Material', desc: 'Steel, aluminium, copper and other inputs', account: '1300 · Raw material inventory' },
    { id: 'CAT-CMP', name: 'Component', desc: 'Bought-out parts used in assemblies', account: '1310 · Component inventory' },
    { id: 'CAT-FG', name: 'Finished Good', desc: 'Products sold to customers', account: '1320 · Finished goods' },
    { id: 'CAT-PKG', name: 'Packaging', desc: 'Cartons, pallets and wrapping', account: '1330 · Packaging stock' },
    { id: 'CAT-CON', name: 'Consumable', desc: 'Paint, lubricants and shop-floor consumables', account: '5400 · Consumables expense' },
    { id: 'CAT-SVC', name: 'Service', desc: 'Non-stock services billed to customers', account: '4100 · Service revenue' },
  ];

  db.warehouses = [
    { id: 'WH-PUN', name: 'Pune Main Warehouse', city: 'Pune', address: 'Plot 42, MIDC Bhosari', manager: 'Suresh Kumar', capacity: 12000, type: 'Finished goods & components', bins: 240 },
    { id: 'WH-CHK', name: 'Chakan Plant Store', city: 'Chakan', address: 'Gat 118, Chakan Industrial Area Phase II', manager: 'Manoj Joshi', capacity: 20000, type: 'Raw material & consumables', bins: 410 },
    { id: 'WH-BLR', name: 'Bengaluru Depot', city: 'Bengaluru', address: 'Peenya Industrial Area, 2nd Stage', manager: 'Suresh Kumar', capacity: 5000, type: 'Regional distribution', bins: 96 },
  ];

  const mv = []; let m = 1000;
  const mvTypes = [['Receipt', 30], ['Issue to production', 22], ['Delivery to customer', 25], ['Transfer', 12], ['Adjustment', 6], ['Return', 5]];
  for (let i = 0; i < 36; i++) {
    const it = pick(db.items.filter(x => x.stock != null));
    const type = weighted(mvTypes);
    const qty = Math.max(1, Math.round((it.demand || 50) * (0.05 + R() * 0.3)));
    const sign = ['Receipt', 'Return'].includes(type) ? 1 : type === 'Adjustment' ? (R() > .5 ? 1 : -1) : -1;
    const whs = Object.keys(it.stockByWh || {}); const wh = whs[0] || 'WH-PUN';
    mv.push({ id: `MV-${++m}`, date: at(daysAgo(between(0, 45)), between(9, 18), between(0, 59)), itemCode: it.code, item: it.name, type, qty: sign * qty, uom: it.uom, from: sign < 0 ? wh : type === 'Transfer' ? 'WH-CHK' : '—', to: sign > 0 ? wh : type === 'Transfer' ? 'WH-PUN' : '—', ref: type === 'Receipt' ? pick(['GRN-2011', 'GRN-2012', 'GRN-2013']) : type === 'Delivery to customer' ? pick(['SO-1041', 'SO-1042', 'SO-1043']) : type === 'Issue to production' ? pick(['PRO-1042', 'PRO-1043']) : '—', by: pick(['Suresh Kumar', 'Manoj Joshi']), value: Math.abs(qty * (it.rate || 0)) });
  }
  mv.sort((a, b) => b.date.localeCompare(a.date));
  db.stockMovements = mv;

  /* ---------------- SALES DOCS (extend) ---------------- */
  const sellable = () => db.items.filter(i => i.sellable);
  const mkLines = () => {
    const k = between(1, 3); const used = new Set(); const lines = [];
    for (let i = 0; i < k; i++) { let it; do { it = pick(sellable()); } while (used.has(it.code)); used.add(it.code); lines.push({ itemCode: it.code, desc: it.name, qty: it.type === 'Service' ? between(1, 4) : between(2, 30), rate: it.salePrice, disc: pick([0, 0, 0, 2, 5]), tax: 18 }); }
    return lines;
  };
  const docTotal = lines => lines.reduce((s, l) => { const net = l.qty * l.rate * (1 - (l.disc || 0) / 100); return s + net + net * (l.tax || 0) / 100; }, 0);
  const custs = db.customers;
  let qn = 4013;
  for (let i = 0; i < 7; i++) {
    const c = custs[(i + 3) % custs.length]; const lines = mkLines(); const d = daysAgo(between(2, 50));
    db.quotations.push({ id: `Q-${++qn}`, customerId: c.id, customer: c.name, value: Math.round(docTotal(lines)), date: iso(d), expiry: iso(new Date(d.getTime() + 21 * DAY)), ver: 'v1', status: pick(['Sent', 'Sent', 'Accepted', 'Draft', 'Rejected', 'Expired']), lines, owner: c.owner });
  }
  let so = 1043;
  for (let i = 0; i < 7; i++) {
    const c = custs[(i + 1) % custs.length]; const lines = mkLines(); const d = daysAgo(between(1, 60));
    db.salesOrders.unshift({ id: `SO-${++so}`, customerId: c.id, customer: c.name, value: Math.round(docTotal(lines)), date: iso(d), delivery: iso(new Date(d.getTime() + between(7, 21) * DAY)), items: lines.length, status: pick(['Confirmed', 'In Progress', 'Delivered', 'Invoiced', 'Confirmed']), lines, owner: c.owner });
  }
  db.salesOrders.sort((a, b) => b.date.localeCompare(a.date));

  // Invoices: extend existing three with dates + more
  db.customerInvoices.forEach((inv, i) => { inv.date = inv.date || iso(daysAgo(25 + i * 4)); inv.paid = inv.paid ?? (inv.status === 'Paid' ? inv.amount : 0); });
  let inv = 3023;
  for (let i = 0; i < 16; i++) {
    const c = custs[i % custs.length]; const lines = mkLines(); const d = daysAgo(between(3, 120)); const due = new Date(d.getTime() + 30 * DAY);
    const amount = Math.round(docTotal(lines));
    let status, paid = 0;
    if (due < T0) { status = R() < 0.65 ? 'Paid' : R() < 0.5 ? 'Partially Paid' : 'Overdue'; } else { status = R() < 0.3 ? 'Paid' : 'Pending'; }
    if (status === 'Paid') paid = amount; if (status === 'Partially Paid') paid = round(amount * 0.4, 100);
    db.customerInvoices.push({ id: `INV-${++inv}`, customerId: c.id, customer: c.name, amount, paid, date: iso(d), due: iso(due), status, lines, soId: '' });
  }
  db.customerInvoices.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  // re-evaluate overdue for any unpaid past due
  db.customerInvoices.forEach(x => { if (['Pending'].includes(x.status) && new Date(x.due) < T0) x.status = 'Overdue'; });

  db.customers.forEach(c => { c.outstanding = db.customerInvoices.filter(i => i.customerId === c.id).reduce((a, i) => a + Math.max(0, i.amount - (i.paid || 0)), 0); });

  db.salesReturns = [
    { id: 'SR-1001', date: iso(daysAgo(12)), invoiceId: db.customerInvoices[2]?.id, customer: db.customerInvoices[2]?.customer, itemCode: 'FG-103', item: 'Bracket C', qty: 40, amount: 40120, reason: 'Dimensional mismatch', status: 'Credit note issued' },
    { id: 'SR-1002', date: iso(daysAgo(6)), invoiceId: db.customerInvoices[4]?.id, customer: db.customerInvoices[4]?.customer, itemCode: 'FG-104', item: 'Valve Body E', qty: 3, amount: 21948, reason: 'Damaged in transit', status: 'Pending inspection' },
    { id: 'SR-1003', date: iso(daysAgo(3)), invoiceId: db.customerInvoices[6]?.id, customer: db.customerInvoices[6]?.customer, itemCode: 'FG-102', item: 'Motor Frame B', qty: 2, amount: 29500, reason: 'Wrong variant supplied', status: 'Approved' },
    { id: 'SR-1004', date: iso(daysAgo(28)), invoiceId: db.customerInvoices[8]?.id, customer: db.customerInvoices[8]?.customer, itemCode: 'FG-101', item: 'Pump Assembly A', qty: 1, amount: 56640, reason: 'Customer changed requirement', status: 'Rejected' },
  ];

  /* ---------------- FINANCE ---------------- */
  const months = [];
  for (let i = 11; i >= 0; i--) { const d = new Date(T0.getFullYear(), T0.getMonth() - i, 1); months.push(d); }
  db.financeMonthly = months.map((d, i) => {
    const revenue = round((8.6 + i * 0.32 + (R() - 0.4) * 0.9) * 1e6, 10000);
    const expenses = round(revenue * (0.7 + R() * 0.1), 10000);
    return { month: d.toLocaleString('en-IN', { month: 'short' }), year: d.getFullYear(), key: iso(d).slice(0, 7), revenue, expenses, target: round((9 + i * 0.3) * 1e6, 100000) };
  });

  const ex = []; let e = 1000;
  const payees = { 'Rent & Facilities': ['MIDC Estates', 'Chakan Industrial Park'], 'Utilities': ['MSEDCL Electricity', 'Pune Municipal Water', 'Airtel Business'], 'Travel & Conveyance': ['IndiGo Airlines', 'Ola Corporate', 'Hotel Sayaji'], 'Freight & Logistics': ['VRL Logistics', 'Gati Express', 'Blue Dart'], 'Marketing & Ads': ['Google India', 'LinkedIn India', 'Expo Events Pvt Ltd'], 'Office Supplies': ['Amazon Business', 'Kokuyo Camlin'], 'Repairs & Maintenance': ['Siemens Service', 'Local Electrical Works'], 'Software & IT': ['Microsoft India', 'Zoho Corp', 'AWS India'], 'Professional Fees': ['Kulkarni & Associates CA', 'Legal Desk LLP'], 'Staff Welfare': ['Annapurna Caterers', 'Decathlon Corporate'] };
  for (let i = 0; i < 34; i++) {
    const cat = weighted([['Freight & Logistics', 14], ['Travel & Conveyance', 14], ['Utilities', 10], ['Marketing & Ads', 9], ['Repairs & Maintenance', 9], ['Office Supplies', 8], ['Software & IT', 8], ['Professional Fees', 6], ['Staff Welfare', 7], ['Rent & Facilities', 4]]);
    const amt = round(cat === 'Rent & Facilities' ? 350000 + R() * 100000 : cat === 'Marketing & Ads' ? 20000 + R() * 120000 : 1500 + R() * R() * 90000, 10);
    const d = daysAgo(between(0, 88));
    const status = d > daysAgo(7) ? weighted([['Pending', 60], ['Approved', 40]]) : weighted([['Approved', 55], ['Reimbursed', 30], ['Rejected', 5], ['Pending', 10]]);
    ex.push({ id: `EXP-${++e}`, date: iso(d), category: cat, payee: pick(payees[cat]), amount: amt, gst: Math.round(amt * 0.18), paidVia: pick(['Bank transfer', 'UPI', 'Corporate card', 'Cash']), submittedBy: pick(['Arun Verma', 'Neha Singh', 'Suresh Kumar', 'Priya Nair', 'Amit Desai', 'Vikram Rao']), status, receipt: R() > 0.15, notes: '' });
  }
  ex.sort((a, b) => b.date.localeCompare(a.date));
  db.expenses = ex;

  const ic = []; let k = 1000;
  db.customerInvoices.filter(x => x.paid > 0).forEach(x => ic.push({ id: `INC-${++k}`, date: iso(new Date(new Date(x.date).getTime() + between(5, 28) * DAY) > T0 ? T0 : new Date(new Date(x.date).getTime() + between(5, 28) * DAY)), source: 'Sales receipt', party: x.customer, ref: x.id, amount: x.paid, mode: pick(['NEFT', 'RTGS', 'UPI', 'Cheque']) }));
  [['Scrap sale', 'Shree Metal Recyclers', 84500], ['Interest income', 'HDFC Bank', 41200], ['Service income', 'Orbit Pumps Pvt Ltd', 60000], ['Export incentive', 'DGFT (RoDTEP)', 36800], ['Service income', 'Saffron Hotels Group', 15000]].forEach(([source, party, amount]) => ic.push({ id: `INC-${++k}`, date: iso(daysAgo(between(2, 80))), source, party, ref: '—', amount, mode: 'NEFT' }));
  ic.sort((a, b) => b.date.localeCompare(a.date));
  db.incomes = ic;

  const pm = []; let p = 1000;
  db.incomes.filter(x => x.source === 'Sales receipt').forEach(x => pm.push({ id: `PMT-${++p}`, type: 'customer', direction: 'Received', refId: x.ref, party: x.party, amount: x.amount, date: x.date, mode: x.mode, status: 'Completed' }));
  db.vendorInvoices.forEach(v => v.date = v.date || iso(daysAgo(between(10, 30))));
  [['VI-3001', 'Vendor A', 480000, 9], ['—', 'Vendor D', 95000, 16], ['—', 'MSEDCL Electricity', 212400, 21]].forEach(([refId, party, amount, ago]) => pm.push({ id: `PMT-${++p}`, type: 'vendor', direction: 'Paid', refId, party, amount, date: iso(daysAgo(ago)), mode: 'RTGS', status: 'Completed' }));
  pm.sort((a, b) => b.date.localeCompare(a.date));
  db.payments = pm;

  /* ---------------- NOTIFICATIONS / SETTINGS ---------------- */
  db.notifications = [
    { id: 'N-01', level: 'critical', title: 'Stockout predicted', msg: 'IT-100 Steel Plate projected below safety stock in 12 days', read: false, ts: at(T0, 8, 10), link: 'inventory/stock' },
    { id: 'N-02', level: 'warning', title: 'Invoice approval pending', msg: 'VI-3002 from Vendor C is awaiting approval', read: false, ts: at(T0, 9, 25), link: 'purchasing/vi' },
    { id: 'N-03', level: 'info', title: 'New website enquiry', msg: `${leads.find(l => l.stage === 'New')?.company || 'A prospect'} submitted the contact form`, read: false, ts: at(T0, 10, 2), link: 'crm/leads' },
    { id: 'N-04', level: 'success', title: 'Deal won', msg: `${leads.find(l => l.stage === 'Won')?.company || 'A customer'} confirmed their order`, read: true, ts: at(daysAgo(1), 16, 40), link: 'crm/pipeline' },
    { id: 'N-05', level: 'attention', title: 'Leave request', msg: 'Rajesh Kumar applied for 3 days casual leave', read: true, ts: at(daysAgo(1), 11, 5), link: 'hrms/leave' },
  ];
  db.settings = db.settings || {
    company: { name: 'Acme Industries Pvt Ltd', legalName: 'Acme Industries Private Limited', gstin: '27AAACA0000A1Z5', pan: 'AAACA0000A', address: 'Plot 42, MIDC Bhosari, Pune, Maharashtra 411026', phone: '+91 20 4000 1200', email: 'accounts@acme-industries.in', fyStart: 'April', currency: 'INR (₹)', timezone: 'Asia/Kolkata' },
    prefs: { devLog: false, density: 'comfortable', landing: 'dashboard' },
    notify: { overdueFollowUps: true, newLeads: true, lowStock: true, approvals: true, dailyDigest: false },
  };
  db.salesTargets = Object.fromEntries(SALES_REPS.map((r, i) => [r, [4500000, 3600000, 3000000, 4000000, 2400000][i]]));

  if (db.auditLog && db.auditLog.length === 0) {
    const A = [
      [0, 9, 'Neha Singh', 'MOVE', 'Lead', leads[1]?.id, 'Contacted', 'Qualified'],
      [0, 10, 'Anita Sharma', 'APPROVE', 'VendorInvoice', 'VI-3001', 'Pending', 'Approved'],
      [0, 11, 'Suresh Kumar', 'ADJUST', 'Item', 'IT-100', 92, 80, 'Cycle count CC-101'],
      [1, 15, 'Amit Desai', 'CREATE', 'Quotation', db.quotations[3]?.id, null, { customer: db.quotations[3]?.customer }],
      [1, 16, 'Kavita Iyer', 'APPROVE', 'LeaveRequest', 'LV-102', 'Pending', 'Approved'],
      [2, 12, 'Rahul Mehta', 'APPROVE', 'PurchaseOrder', 'PO-2014', 'Pending', 'Approved'],
      [2, 17, 'Sneha Pillai', 'CREATE', 'Lead', leads[5]?.id, null, { company: leads[5]?.company, source: leads[5]?.source }],
      [3, 11, 'Arun Verma', 'PAYMENT', 'Invoice', db.customerInvoices[5]?.id, null, { status: 'Paid' }],
      [4, 10, 'Vikram Rao', 'CREATE', 'PurchaseRequisition', 'PR-103', null, { item: 'Motor 5HP', qty: 25 }],
      [5, 14, 'Anita Sharma', 'UPDATE', 'Customer', 'CU-004', { creditLimit: 6000000 }, { creditLimit: 8000000 }, 'Annual credit review'],
      [6, 9, 'Priya Nair', 'RELEASE', 'ProductionOrder', 'PRO-1043', 'Planned', 'In Progress'],
      [7, 18, 'Karan Malhotra', 'MOVE', 'Lead', leads[8]?.id, 'Proposal', 'Lost', 'Price too high'],
    ];
    A.forEach(([ago, h, user, action, entity, entityId, prev, next, reason = '']) => db.auditLog.push({ id: '', ts: at(daysAgo(ago), h, between(0, 59)), user, action, entity, entityId, prev, next, reason }));
    db.auditLog.sort((a, b) => b.ts.localeCompare(a.ts));
    db.auditLog.forEach((a, i) => { a.id = `AUD-${String(db.auditLog.length - i).padStart(4, '0')}`; });
  }

  /* ---------------- v5: records that need IDs / richer data for full CRUD ---------------- */
  db.trainings.forEach((t, i) => {
    t.id = t.id || `TRN-${101 + i}`;
    const pool = db.employees.filter(e => t.cat === 'Technical' ? ['Production', 'Quality'].includes(e.dept) : t.cat === 'Soft Skills' ? e.dept === 'Sales' : true);
    t.participants = t.participants || pool.slice(0, Math.min(pool.length, 3 + i)).map(e => e.id);
    t.enrolled = t.participants.length;
    t.capacity = t.capacity || [12, 50, 15, 20][i] || 20;
    t.cost = t.cost ?? [85000, 0, 48000, 120000][i] ?? 0;
    t.mode = t.mode || ['Classroom', 'Classroom', 'Workshop', 'Online'][i] || 'Classroom';
    t.venue = t.venue || ['Chakan Plant', 'Pune HQ', 'Pune HQ', 'Online (Zoom)'][i] || 'Pune HQ';
    t.durationDays = t.durationDays || parseInt(t.dur) || 1;
    t.completed = t.completed || (t.status === 'Completed' ? [...t.participants] : []);
  });
  db.performance.forEach((p, i) => {
    p.id = p.id || `REV-${101 + i}`;
    p.empId = p.empId || db.employees.find(e => e.name === p.name)?.id || '';
    p.cycle = p.cycle || 'FY26 annual';
    p.goals = p.goals ?? [5, 6, 4, 5][i] ?? 4;
    p.goalsMet = p.goalsMet ?? [4, 6, 3, 0][i] ?? 0;
    p.status = p.status || (p.mgrDone ? 'Completed' : p.self ? 'Manager review' : 'Self review');
    p.comments = p.comments || '';
  });
  ['Kavita Iyer', 'Vikram Rao', 'Priya Nair', 'Neha Singh'].forEach((n, i) => { if (!db.performance.some(p => p.name === n)) { const e = db.employees.find(x => x.name === n); if (e) db.performance.push({ id: `REV-${110 + i}`, empId: e.id, name: n, dept: e.dept, mgr: e.manager || 'Rahul Mehta', cycle: 'FY26 annual', self: i % 2 === 0, mgrDone: false, rating: null, goals: 5, goalsMet: 0, status: i % 2 === 0 ? 'Manager review' : 'Self review', comments: '' }); } });
  db.payroll.forEach(p => { const e = db.employees.find(x => x.name === p.emp); p.empId = p.empId || e?.id || ''; p.dept = p.dept || e?.dept || ''; p.month = p.month || iso(new Date(T0.getFullYear(), T0.getMonth(), 1)).slice(0, 7); p.basic = p.basic || Math.round(p.gross * 0.5); p.hra = p.hra || Math.round(p.gross * 0.2); p.allow = p.allow ?? p.gross - p.basic - p.hra; p.pf = p.pf || Math.round(p.basic * 0.12); p.tds = p.tds ?? p.ded - p.pf - 200; p.pt = p.pt ?? 200; });
  db.employees.filter(e => !db.payroll.some(p => p.empId === e.id) && e.ctc).forEach((e, i) => { const gross = Math.round(e.ctc / 12); const basic = Math.round(gross * 0.5), hra = Math.round(gross * 0.2), pf = Math.round(basic * 0.12), tds = Math.round(gross * 0.06); db.payroll.push({ id: `PAY-${String(10 + i).padStart(3, '0')}`, empId: e.id, emp: e.name, dept: e.dept, month: iso(new Date(T0.getFullYear(), T0.getMonth(), 1)).slice(0, 7), basic, hra, allow: gross - basic - hra, gross, pf, tds, pt: 200, ded: pf + tds + 200, net: gross - pf - tds - 200, status: 'Ready' }); });

  const STAGES_R = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];
  db.recruitment.forEach((r, i) => { r.location = r.location || (r.dept === 'Production' ? 'Chakan Plant' : 'Pune HQ'); r.type = r.type || 'Full-time'; r.salaryMin = r.salaryMin || [900000, 1200000][i] || 600000; r.salaryMax = r.salaryMax || [1300000, 1800000][i] || 900000; r.hiringManager = r.hiringManager || (r.dept === 'Production' ? 'Priya Nair' : 'Neha Singh'); r.closing = r.closing || iso(new Date(T0.getTime() + (20 + i * 10) * DAY)); r.description = r.description || ''; });
  if (!db.recruitment.some(r => r.id === 'REQ-103')) db.recruitment.push(
    { id: 'REQ-103', title: 'Accounts Executive', dept: 'Finance', openings: 1, candidates: 0, posted: iso(daysAgo(12)), priority: 'Medium', status: 'Open', location: 'Pune HQ', type: 'Full-time', salaryMin: 360000, salaryMax: 480000, hiringManager: 'Anita Sharma', closing: iso(new Date(T0.getTime() + 25 * DAY)), description: 'GST filing, AP/AR, Tally' },
    { id: 'REQ-104', title: 'QC Inspector', dept: 'Quality', openings: 2, candidates: 0, posted: iso(daysAgo(30)), priority: 'Low', status: 'On hold', location: 'Chakan Plant', type: 'Contract', salaryMin: 300000, salaryMax: 420000, hiringManager: 'Deepak Patil', closing: iso(new Date(T0.getTime() + 40 * DAY)), description: '' });
  if (!db.candidates) {
    db.candidates = []; let c = 100;
    const srcs = ['Naukri', 'LinkedIn', 'Referral', 'Careers page', 'Consultant'];
    db.recruitment.forEach((r, ri) => {
      const n = [7, 6, 4, 0][ri] ?? 0;
      for (let k = 0; k < n; k++) {
        const name = `${pick(FIRST)} ${pick(LAST)}`;
        const stage = weighted([['Applied', 25], ['Screening', 25], ['Interview', 25], ['Offer', 10], ['Rejected', 15]]);
        db.candidates.push({ id: `CAN-${++c}`, reqId: r.id, name, email: `${name.split(' ')[0].toLowerCase()}.${name.split(' ')[1].toLowerCase()}@mail.com`, phone: `+91 9${between(6, 9)}${between(100, 999)} ${between(10000, 99999)}`, experience: between(1, 12), currentCtc: round(between(3, 14) * 100000, 10000), expectedCtc: round(between(4, 18) * 100000, 10000), noticeDays: pick([15, 30, 60, 90]), source: pick(srcs), stage, interviewDate: stage === 'Interview' ? iso(new Date(T0.getTime() + between(1, 9) * DAY)) : '', rating: stage === 'Applied' ? null : between(2, 5), notes: '', applied: iso(daysAgo(between(2, 30))) });
      }
      r.candidates = db.candidates.filter(x => x.reqId === r.id).length;
    });
  }

  db.users.forEach((u, i) => { u.id = u.id || `USR-${String(i + 1).padStart(3, '0')}`; u.phone = u.phone || ''; u.dept = u.dept || db.employees.find(e => e.email === u.email || e.name === u.name)?.dept || ''; u.mfa = u.mfa ?? i < 2; });
  [['Neha Singh', 'sales@acme.com', 'Sales Manager'], ['Nisha B', 'purch-exec@acme.com', 'Purchase Executive'], ['System Admin', 'admin@acme.com', 'Administrator']].forEach(([name, email, role]) => { if (!db.users.some(u => u.email === email)) db.users.push({ id: `USR-${String(db.users.length + 1).padStart(3, '0')}`, name, email, role, status: 'Active', lastLogin: '—', phone: '', dept: role === 'Administrator' ? 'IT' : '', mfa: role === 'Administrator' }); });

  const ALL = ['view', 'create', 'edit', 'delete', 'approve', 'export'];
  const M = ['dashboard', 'crm', 'sales', 'purchasing', 'inventory', 'manufacturing', 'supplychain', 'finance', 'hr', 'reports', 'ai', 'admin'];
  const full = mods => Object.fromEntries(M.map(m => [m, mods.includes(m) || mods === '*' ? [...ALL] : ['view']]));
  const mk = (spec) => { const o = Object.fromEntries(M.map(m => [m, []])); o.dashboard = ['view']; Object.entries(spec).forEach(([m, a]) => o[m] = a === '*' ? [...ALL] : a); return o; };
  db.roles = db.roles || [
    { id: 'ROLE-ADM', name: 'Administrator', desc: 'Full access including users, roles and system settings', system: true, perms: Object.fromEntries(M.map(m => [m, [...ALL]])) },
    { id: 'ROLE-CEO', name: 'CEO', desc: 'Sees everything; approves high-value items', system: true, perms: Object.fromEntries(M.map(m => [m, [...ALL]])) },
    { id: 'ROLE-CFO', name: 'CFO', desc: 'Finance owner; approves payments and expenses', system: true, perms: mk({ finance: '*', purchasing: ['view', 'approve', 'export'], sales: ['view', 'export'], crm: ['view'], inventory: ['view', 'export'], hr: ['view', 'export'], reports: '*', manufacturing: ['view'], supplychain: ['view'], ai: ['view'], admin: ['view'] }) },
    { id: 'ROLE-SAL', name: 'Sales Manager', desc: 'Leads, pipeline, quotations and customers', system: true, perms: mk({ crm: '*', sales: ['view', 'create', 'edit', 'approve', 'export'], inventory: ['view'], reports: ['view', 'export'], ai: ['view'] }) },
    { id: 'ROLE-PUR', name: 'Purchase Manager', desc: 'Requisitions, RFQs, purchase orders, suppliers', system: true, perms: mk({ purchasing: '*', inventory: ['view', 'create', 'edit', 'export'], supplychain: '*', reports: ['view', 'export'], finance: ['view'] }) },
    { id: 'ROLE-PEX', name: 'Purchase Executive', desc: 'Raises requisitions and RFQs', system: true, perms: mk({ purchasing: ['view', 'create', 'edit'], inventory: ['view'], supplychain: ['view'] }) },
    { id: 'ROLE-WH', name: 'Warehouse Manager', desc: 'Stock, receipts, transfers, cycle counts', system: true, perms: mk({ inventory: '*', purchasing: ['view', 'create', 'edit'], supplychain: ['view'], reports: ['view', 'export'] }) },
    { id: 'ROLE-PRD', name: 'Production Manager', desc: 'BOMs, production orders, machines, quality', system: true, perms: mk({ manufacturing: '*', inventory: ['view', 'create'], supplychain: ['view', 'create', 'edit'], reports: ['view', 'export'] }) },
    { id: 'ROLE-HR', name: 'HR Manager', desc: 'Employees, attendance, leave, payroll, hiring, training', system: true, perms: mk({ hr: '*', reports: ['view', 'export'], admin: ['view'] }) },
  ];
  db.settings.system = db.settings.system || { numbering: { quotation: 'Q-', order: 'SO-', invoice: 'INV-', po: 'PO-', employee: 'E-' }, sessionTimeoutMin: 30, passwordMinLength: 8, requireMfaForAdmins: true, dateFormat: 'DD MMM YYYY', weekStart: 'Monday', fiscalYearStart: 'April', defaultGst: 18, lowStockEmail: true, permissionMode: 'simple' };

  db._seedVersion = SEED_VERSION;
}
