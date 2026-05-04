const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const { DataTypes } = require('sequelize');

const NameHistory = sequelize.define('NameHistory', {
  neq: DataTypes.STRING,
  name: DataTypes.STRING,
  englishName: DataTypes.STRING,
  nameStatus: DataTypes.STRING,
  nameType: DataTypes.STRING,
  startDate: DataTypes.DATE,
  endDate: DataTypes.DATE,
}, { timestamps: true });

async function importNoms() {
  console.log('🚀 Import de l\'historique des noms...\n');
  await sequelize.authenticate();
  await NameHistory.sync();
  console.log('✅ Table NameHistory créée\n');

  const fileStream = fs.createReadStream('C:\\Users\\elvis\\Downloads\\Nom.csv');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let errors = 0;
  
  for await (const line of rl) {
    if (isFirstLine) { isFirstLine = false; continue; }
    if (!line.trim()) continue;
    
    const parts = line.split(',');
    if (parts.length < 7) continue;
    
    const neq = parts[0]?.replace(/"/g, '').trim();
    const name = parts[1]?.replace(/"/g, '').trim();
    const englishName = parts[2]?.replace(/"/g, '').trim();
    const nameStatus = parts[3]?.replace(/"/g, '').trim();
    const nameType = parts[4]?.replace(/"/g, '').trim();
    const startDateRaw = parts[5]?.replace(/"/g, '').trim();
    const endDateRaw = parts[6]?.replace(/"/g, '').trim();
    
    if (!neq || !name) continue;
    
    // Convertir les dates, gérer les valeurs vides
    let startDate = null;
    let endDate = null;
    
    try {
      if (startDateRaw && startDateRaw !== '') {
        const date = new Date(startDateRaw);
        if (!isNaN(date.getTime())) startDate = date;
      }
      if (endDateRaw && endDateRaw !== '') {
        const date = new Date(endDateRaw);
        if (!isNaN(date.getTime())) endDate = date;
      }
    } catch (e) {
      // Ignorer les erreurs de date
    }
    
    try {
      await NameHistory.create({ 
        neq, 
        name, 
        englishName: englishName || null,
        nameStatus: nameStatus || null,
        nameType: nameType || null,
        startDate, 
        endDate 
      });
      imported++;
      if (imported % 1000 === 0) console.log(`📊 ${imported} historiques importés`);
    } catch (err) {
      errors++;
    }
  }
  
  console.log(`\n✅ ${imported} historiques de noms importés (${errors} erreurs ignorées)`);
  await sequelize.close();
}

importNoms();