const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const { DataTypes } = require('sequelize');

const NameHistory = sequelize.define('NameHistory', {
  neq: DataTypes.STRING,
  frenchName: DataTypes.TEXT,
  englishName: DataTypes.TEXT,
  nameStatus: DataTypes.STRING,
  nameType: DataTypes.STRING,
  startDate: DataTypes.DATE,
  endDate: DataTypes.DATE,
}, { timestamps: true });

async function importNomsV3() {
  console.log('🚀 Import de l\'historique des noms (v3)...\n');
  await sequelize.authenticate();
  await NameHistory.sync();
  console.log('✅ Table NameHistory créée\n');

  const fileStream = fs.createReadStream('C:\\Users\\elvis\\Downloads\\Nom.csv');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let errors = 0;
  let lineCount = 0;
  
  for await (const line of rl) {
    lineCount++;
    if (isFirstLine) { isFirstLine = false; continue; }
    if (!line.trim()) continue;
    
    // Parser simple sans gestion complexe des guillemets
    const parts = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        parts.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    parts.push(current);
    
    // Nettoyer
    const clean = parts.map(p => p.replace(/^"|"$/g, '').trim());
    
    if (clean.length < 7) {
      errors++;
      continue;
    }
    
    const neq = clean[0];
    const frenchName = clean[1];
    const englishName = clean[2] || null;
    const nameStatus = clean[3];
    const nameType = clean[4];
    const startDateRaw = clean[5];
    const endDateRaw = clean[6];
    
    if (!neq || !frenchName || neq === 'NEQ') {
      errors++;
      continue;
    }
    
    // Conversion des dates
    let startDate = null;
    let endDate = null;
    if (startDateRaw && startDateRaw !== '') {
      const date = new Date(startDateRaw);
      if (!isNaN(date.getTime())) startDate = date;
    }
    if (endDateRaw && endDateRaw !== '') {
      const date = new Date(endDateRaw);
      if (!isNaN(date.getTime())) endDate = date;
    }
    
    try {
      await NameHistory.create({
        neq,
        frenchName: frenchName.substring(0, 500),
        englishName: englishName ? englishName.substring(0, 500) : null,
        nameStatus: nameStatus || null,
        nameType: nameType || null,
        startDate,
        endDate
      });
      imported++;
      if (imported % 10000 === 0) console.log(`📊 ${imported.toLocaleString()} historiques importés`);
    } catch (err) {
      errors++;
      if (errors < 10) console.log(`❌ Erreur: ${err.message.substring(0, 100)}`);
    }
  }
  
  console.log(`\n✅ ${imported.toLocaleString()} historiques de noms importés`);
  console.log(`📊 Lignes traitées: ${(lineCount - 1).toLocaleString()}`);
  console.log(`❌ Erreurs: ${errors.toLocaleString()}`);
  await sequelize.close();
}

importNomsV3();