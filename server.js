require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const { nanoid } = require("nanoid");
const morgan = require("morgan");
const cors = require("cors");
const nodemailer = require("nodemailer");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_PATH = path.join(__dirname, "data", "puppies.json");
const CONTACT_PATH = path.join(__dirname, "data", "contact.json");
const PAYMENT_PATH = path.join(__dirname, "data", "payments.json");
const CONTACT_SUBMISSIONS_PATH = path.join(__dirname, "data", "contact_submissions.json");

app.use(morgan("dev"));
app.use(express.json({ limit: "20mb" }));
app.use(cors());
app.use(express.static(path.join(__dirname, "public")));

app.get("/admin", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

function readPuppies() {
  if (!fs.existsSync(DATA_PATH)) {
    fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
    fs.writeFileSync(DATA_PATH, "[]");
  }
  const raw = fs.readFileSync(DATA_PATH, "utf-8");
  return JSON.parse(raw || "[]");
}

function writePuppies(data) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
}

function readContact() {
  if (!fs.existsSync(CONTACT_PATH)) {
    fs.mkdirSync(path.dirname(CONTACT_PATH), { recursive: true });
    fs.writeFileSync(
      CONTACT_PATH,
      JSON.stringify(
        {
          phone: "(888) 671-0518",
          email: "concierge@puppyspot.com",
          hours: "Daily from 8 AM to Midnight"
        },
        null,
        2
      )
    );
  }
  const raw = fs.readFileSync(CONTACT_PATH, "utf-8");
  return JSON.parse(raw || "{}");
}

function writeContact(data) {
  fs.writeFileSync(CONTACT_PATH, JSON.stringify(data, null, 2));
}

function readPayments() {
  if (!fs.existsSync(PAYMENT_PATH)) {
    fs.mkdirSync(path.dirname(PAYMENT_PATH), { recursive: true });
    fs.writeFileSync(
      PAYMENT_PATH,
      JSON.stringify(
        [
          { id: nanoid(6), label: "PayPal", handle: "payments@puppyspot.com", link: "https://paypal.me/puppyspot" },
          { id: nanoid(6), label: "Cash App", handle: "$PuppySpot", link: "https://cash.app/$PuppySpot" },
          { id: nanoid(6), label: "Venmo", handle: "@PuppySpot", link: "https://venmo.com/u/PuppySpot" }
        ],
        null,
        2
      )
    );
  }
  const raw = fs.readFileSync(PAYMENT_PATH, "utf-8");
  return JSON.parse(raw || "[]");
}

function writePayments(data) {
  fs.writeFileSync(PAYMENT_PATH, JSON.stringify(data, null, 2));
}

function readSubmissions() {
  if (!fs.existsSync(CONTACT_SUBMISSIONS_PATH)) {
    fs.mkdirSync(path.dirname(CONTACT_SUBMISSIONS_PATH), { recursive: true });
    fs.writeFileSync(CONTACT_SUBMISSIONS_PATH, "[]");
  }
  const raw = fs.readFileSync(CONTACT_SUBMISSIONS_PATH, "utf-8");
  return JSON.parse(raw || "[]");
}

function writeSubmissions(data) {
  fs.writeFileSync(CONTACT_SUBMISSIONS_PATH, JSON.stringify(data, null, 2));
}

let mailTransporter;

function getMailTransporter() {
  if (mailTransporter) return mailTransporter;
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    console.warn("SMTP credentials missing; skipping email delivery.");
    return null;
  }
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? ["true", "1", "yes"].includes(String(process.env.SMTP_SECURE).toLowerCase())
      : port === 465;

  mailTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    tls: { rejectUnauthorized: false },
    connectionTimeout: Number(process.env.SMTP_TIMEOUT || 20000),
    family: 4
  });
  return mailTransporter;
}

async function sendContactEmails(submission) {
  const transporter = getMailTransporter();
  if (!transporter) return;

  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  const adminTo = process.env.ADMIN_EMAIL || from;
  const puppy = submission.puppyName || "this puppy";
  const safeName = submission.name || "there";
  const firstName = safeName.trim().split(/\s+/)[0] || "there";

  const adminHtml = `
    <h3>New puppy inquiry</h3>
    <p>A new inquiry was submitted for <strong>${puppy}</strong>.</p>
    <ul>
      <li><strong>Name:</strong> ${safeName}</li>
      <li><strong>Email:</strong> ${submission.email}</li>
      <li><strong>Phone:</strong> ${submission.phone}</li>
      <li><strong>Address:</strong> ${submission.address}</li>
      <li><strong>Apt / Suite:</strong> ${submission.apt || "N/A"}</li>
      <li><strong>ZIP:</strong> ${submission.zip}</li>
      <li><strong>State:</strong> ${submission.state}</li>
      <li><strong>Puppy:</strong> ${puppy}</li>
      <li><strong>Submitted:</strong> ${submission.createdAt}</li>
    </ul>
  `;

  const userSubject = `We’ve Received Your Inquiry About ${puppy} 🐾`;
  const userHtml = `
    <p>Hello ${firstName},</p>
    <p>Thank you for reaching out about ${puppy}! We’ve successfully received your information, and our team is reviewing the next steps based on your location.</p>
    <p>A PuppySpot advisor will contact you shortly by email or phone to guide you through availability, delivery options, and any questions you may have.</p>
    <p>If you need immediate assistance, feel free to reply to this email.</p>
    <p>Warm regards,<br>PuppySpot Team<br>Trusted Puppy Matchmakers</p>
  `;
  const userText = `Hello ${firstName},

Thank you for reaching out about ${puppy}! We’ve successfully received your information, and our team is reviewing the next steps based on your location.

A PuppySpot advisor will contact you shortly by email or phone to guide you through availability, delivery options, and any questions you may have.

If you need immediate assistance, feel free to reply to this email.

Warm regards,
PuppySpot Team
Trusted Puppy Matchmakers`;

  const adminMessage = {
    from,
    to: adminTo,
    subject: `New inquiry about ${puppy}`,
    html: adminHtml
  };

  const userMessage = {
    from,
    to: submission.email,
    subject: userSubject,
    text: userText,
    html: userHtml
  };

  await transporter.sendMail(adminMessage);
  await transporter.sendMail(userMessage);
}

app.get("/api/puppies", (req, res) => {
  try {
    const puppies = readPuppies();
    res.json(puppies);
  } catch (err) {
    console.error("Failed to read puppies", err);
    res.status(500).json({ error: "Failed to load puppies" });
  }
});

app.get("/api/puppies/:id", (req, res) => {
  try {
    const puppies = readPuppies();
    const puppy = puppies.find(p => p.id === req.params.id);
    if (!puppy) return res.status(404).json({ error: "Puppy not found" });
    res.json(puppy);
  } catch (err) {
    console.error("Failed to read puppy", err);
    res.status(500).json({ error: "Failed to load puppy" });
  }
});

app.get("/api/contact", (_req, res) => {
  try {
    res.json(readContact());
  } catch (err) {
    console.error("Failed to read contact", err);
    res.status(500).json({ error: "Failed to load contact" });
  }
});

app.put("/api/contact", (req, res) => {
  const { phone, email, hours } = req.body || {};
  if (!phone && !email && !hours) {
    return res.status(400).json({ error: "No contact fields provided" });
  }
  try {
    const current = readContact();
    const next = {
      phone: phone || current.phone || "",
      email: email || current.email || "",
      hours: hours || current.hours || ""
    };
    writeContact(next);
    res.json(next);
  } catch (err) {
    console.error("Failed to update contact", err);
    res.status(500).json({ error: "Failed to update contact" });
  }
});

app.get("/api/payments", (_req, res) => {
  try {
    const payments = readPayments().map(p => ({
      ...p,
      qrCode: p.qrCode || ""
    }));
    res.json(payments);
  } catch (err) {
    console.error("Failed to read payments", err);
    res.status(500).json({ error: "Failed to load payments" });
  }
});

function createPayment(req, res) {
  const { label, handle, link, qrCode } = req.body || {};
  if (!label || !handle) return res.status(400).json({ error: "Label and handle are required" });
  try {
    const payments = readPayments();
    const entry = { id: nanoid(6), label, handle, link: link || "", qrCode: qrCode || "" };
    payments.push(entry);
    writePayments(payments);
    res.status(201).json(entry);
  } catch (err) {
    console.error("Failed to add payment", err);
    res.status(500).json({ error: "Failed to add payment" });
  }
}

app.post("/api/payments", createPayment);
app.post("/api/payment", createPayment); // alias in case older frontend points here

app.put("/api/payments/:id", (req, res) => {
  const { label, handle, link, qrCode } = req.body || {};
  if (!label || !handle) return res.status(400).json({ error: "Label and handle are required" });
  try {
    const payments = readPayments();
    const idx = payments.findIndex(p => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Payment not found" });
    payments[idx] = { ...payments[idx], label, handle, link: link || "", qrCode: qrCode || payments[idx].qrCode || "" };
    writePayments(payments);
    res.json(payments[idx]);
  } catch (err) {
    console.error("Failed to update payment", err);
    res.status(500).json({ error: "Failed to update payment" });
  }
});

app.delete("/api/payments/:id", (req, res) => {
  try {
    const payments = readPayments();
    const next = payments.filter(p => p.id !== req.params.id);
    if (next.length === payments.length) return res.status(404).json({ error: "Payment not found" });
    writePayments(next);
    res.json({ ok: true });
  } catch (err) {
    console.error("Failed to delete payment", err);
    res.status(500).json({ error: "Failed to delete payment" });
  }
});

function sendSubmissions(req, res) {
  try {
    res.json(readSubmissions());
  } catch (err) {
    console.error("Failed to read contact submissions", err);
    res.status(500).json({ error: "Failed to load contact submissions" });
  }
}

async function saveSubmission(req, res) {
  const { name, email, phone, address, apt, zip, state, puppyName } = req.body || {};
  if (!name || !email || !phone || !address || !zip || !state) {
    return res.status(400).json({ error: "Missing required contact fields" });
  }
  try {
    const submissions = readSubmissions();
    const entry = {
      id: nanoid(10),
      name,
      email,
      phone,
      address,
      apt: apt || "",
      zip,
      state,
      puppyName: puppyName || "",
      createdAt: new Date().toISOString()
    };
    submissions.unshift(entry);
    writeSubmissions(submissions);
    sendContactEmails(entry).catch(err => {
      console.error("Failed to send contact emails", err);
    });
    res.status(201).json(entry);
  } catch (err) {
    console.error("Failed to save contact submission", err);
    res.status(500).json({ error: "Failed to save contact submission" });
  }
}

app.get("/api/contact-submissions", sendSubmissions);
app.get("/contact-submissions", sendSubmissions); // alias
app.post("/api/contact-submissions", saveSubmission);
app.post("/contact-submissions", saveSubmission); // alias

app.post("/api/puppies", (req, res) => {
  const {
    name,
    breed,
    ageWeeks,
    gender,
    image,
    badgeVideo,
    badgeBanner,
    price,
    birthday,
    momWeight,
    dadWeight,
    color,
    variety,
    registry,
    description,
    breederName,
    breederSince,
    highlights,
    gallery,
    videoUrl
  } = req.body;
  if (!name || !breed || !ageWeeks || !gender || !image) {
    return res.status(400).json({ error: "Missing required fields" });
  }
  try {
    const puppies = readPuppies();
    const newPuppy = {
      id: nanoid(8),
      name,
      breed,
      ageWeeks: Number(ageWeeks),
      gender,
      image,
      badgeVideo: !!badgeVideo,
      badgeBanner: badgeBanner || "",
      price: price ? Number(price) : undefined,
      birthday: birthday || null,
      momWeight: momWeight || "",
      dadWeight: dadWeight || "",
      color: color || "",
      variety: variety || "",
      registry: registry || "",
      description: description || "",
      breederName: breederName || "",
      breederSince: breederSince || "",
      highlights: Array.isArray(highlights) ? highlights : [],
      gallery: Array.isArray(gallery) ? gallery : [image],
      videoUrl: videoUrl || ""
    };
    puppies.unshift(newPuppy);
    writePuppies(puppies);
    res.status(201).json(newPuppy);
  } catch (err) {
    console.error("Failed to create puppy", err);
    res.status(500).json({ error: "Failed to save puppy" });
  }
});

app.put("/api/puppies/:id", (req, res) => {
  try {
    const puppies = readPuppies();
    const idx = puppies.findIndex(p => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Puppy not found" });
    const updated = { ...puppies[idx], ...req.body, id: puppies[idx].id };
    puppies[idx] = updated;
    writePuppies(puppies);
    res.json(updated);
  } catch (err) {
    console.error("Failed to update puppy", err);
    res.status(500).json({ error: "Failed to update puppy" });
  }
});

app.delete("/api/puppies/:id", (req, res) => {
  try {
    const puppies = readPuppies();
    const next = puppies.filter(p => p.id !== req.params.id);
    if (next.length === puppies.length) return res.status(404).json({ error: "Puppy not found" });
    writePuppies(next);
    res.json({ ok: true });
  } catch (err) {
    console.error("Failed to delete puppy", err);
    res.status(500).json({ error: "Failed to delete puppy" });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
