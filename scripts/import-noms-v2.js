const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const { DataTypes } = require('sequelize');

const NameHistory = sequelize.define('NameHistory', {
  neq: DataTypes.STRING,
  name: DataTypes.TEXT,
  englishName: DataTypes.TEXT,
  nameStatus: DataTypes.STRING,
  nameType: DataTypes.STRING,
  startDate: DataTypes.DATE,
  endDate: DataTypes.DATE,
}, { timestamps: true });

async function importNomsV2() {
  console.log('🚀 Import de l\'historique des noms (v2)...\n');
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
    
    // Parser plus robuste
    const values = [];
    let inQuotes = false;
    let current = '';
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current);
    
    // Nettoyer les valeurs
    const clean = values.map(v => v.replace(/^"|"$/g, '').trim());
    
    if (clean.length < 7) {
      errors++;
      continue;
    }
    
    const neq = clean[0];
    const name = clean[1];
    const nameStatus = clean[3];
    const nameType = clean[4];
    const startDateRaw = clean[5];
    const endDateRaw = clean[6];
    
    if (!neq || !name || neq === 'NEQ') {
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
        name: name.substring(0, 500),
        englishName: clean[2]?.substring(0, 500) || null,
        nameStatus: nameStatus || null,
        nameType: nameType || null,
        startDate,
        endDate
      });
      imported++;
      if (imported % 5000 === 0) console.log(`📊 ${imported} historiques importés (ligne ${lineCount})`);
    } catch (err) {
      errors++;
    }
  }
  
  console.log(`\n✅ ${imported} historiques de noms importés`);
  console.log(`📊 Lignes traitées: ${lineCount - 1}`);
  console.log(`❌ Erreurs: ${errors}`);
  await sequelize.close();
}

importNomsV2();