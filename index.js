const express = require('express');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');

const app = express();
const PORT = process.env.PORT || 10000;

// Увеличиваем лимит для больших файлов
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

// CORS
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.get('/', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: 'Word Service работает!',
    endpoints: {
      health: 'GET /',
      fill: 'POST /fill'
    }
  });
});

app.post('/fill', async (req, res) => {
  try {
    console.log('=== Получен запрос на /fill ===');
    
    const { template, data } = req.body;

    // Валидация
    if (!template) {
      console.error('Ошибка: template отсутствует');
      return res.status(400).json({ error: 'template обязателен' });
    }

    if (!data) {
      console.error('Ошибка: data отсутствует');
      return res.status(400).json({ error: 'data обязателен' });
    }

    console.log('Получены данные:', Object.keys(data));
    console.log('Длина Base64 шаблона:', template.length);

    // КРИТИЧНО: Очищаем Base64 от возможных префиксов и пробелов
    let cleanBase64 = template
      .replace(/^data:.*?;base64,/, '') // Убираем data:... префикс если есть
      .replace(/\s/g, ''); // Убираем все пробелы/переносы

    console.log('Длина после очистки:', cleanBase64.length);

    // Декодируем Base64 в Buffer
    let templateBuffer;
    try {
      templateBuffer = Buffer.from(cleanBase64, 'base64');
      console.log('Buffer создан, размер:', templateBuffer.length, 'байт');
    } catch (e) {
      console.error('Ошибка декодирования Base64:', e.message);
      return res.status(400).json({ error: 'Неверный Base64: ' + e.message });
    }

    // Проверяем что это ZIP (Word файлы это ZIP архивы)
    if (templateBuffer.length < 4 || templateBuffer[0] !== 0x50 || templateBuffer[1] !== 0x4B) {
      console.error('Это не ZIP файл! Первые байты:', templateBuffer.slice(0, 4));
      return res.status(400).json({ error: 'Шаблон не является валидным DOCX файлом' });
    }

    console.log('✓ Файл валиден (ZIP сигнатура найдена)');

    // Загружаем ZIP
    let zip;
    try {
      zip = new PizZip(templateBuffer);
      console.log('✓ ZIP загружен успешно');
    } catch (e) {
      console.error('Ошибка загрузки ZIP:', e.message);
      return res.status(400).json({ error: 'Не удалось загрузить шаблон: ' + e.message });
    }

    // Создаём Docxtemplater
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    // Подготавливаем данные (заменяем null/undefined на пустые строки)
    const cleanData = {};
    for (const key in data) {
      const value = data[key];
      if (value === null || value === undefined) {
        cleanData[key] = '';
      } else if (typeof value === 'object') {
        cleanData[key] = JSON.stringify(value);
      } else {
        cleanData[key] = String(value);
      }
    }

    console.log('Подготовленные данные:', Object.keys(cleanData));

    // Заполняем шаблон
    try {
      doc.setData(cleanData);
      doc.render();
      console.log('✓ Документ заполнен успешно');
    } catch (e) {
      console.error('Ошибка рендеринга:', e.message);
      return res.status(500).json({ error: 'Ошибка заполнения: ' + e.message });
    }

    // Генерируем заполненный файл
    const filled = doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE'
    });

    console.log('✓ Файл сгенерирован, размер:', filled.length, 'байт');

    // Отправляем результат
    res.json({
      success: true,
      document: filled.toString('base64'),
      size: filled.length
    });

    console.log('=== Запрос обработан успешно ===\n');

  } catch (error) {
    console.error('=== КРИТИЧЕСКАЯ ОШИБКА ===');
    console.error(error);
    res.status(500).json({ 
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Сервис запущен на порту ${PORT}`);
  console.log(`📍 Адрес: http://0.0.0.0:${PORT}`);
});
