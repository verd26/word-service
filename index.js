const express = require('express');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');

const app = express();
app.use(express.json({ limit: '50mb' }));

// CORS — чтобы n8n мог стучаться
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', '*');
  res.header('Access-Control-Allow-Methods', '*');
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
  } else {
    next();
  }
});

// Основной эндпоинт
app.post('/fill', (req, res) => {
  try {
    const { template, data } = req.body;

    if (!template || !data) {
      return res.status(400).json({ error: 'Нужны template и data' });
    }

    const zip = new PizZip(Buffer.from(template, 'base64'));
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    doc.render(data);

    const buffer = doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });

    res.json({
      document: buffer.toString('base64')
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Сервис запущен на порту ${port}`);
});
