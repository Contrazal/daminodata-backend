const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Subscription = sequelize.define('Subscription', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'Users', key: 'id' } },
  stripeCustomerId: { type: DataTypes.STRING, allowNull: false },
  stripeSubscriptionId: { type: DataTypes.STRING, allowNull: false },
  stripePriceId: { type: DataTypes.STRING, allowNull: false },
  status: { type: DataTypes.ENUM('active', 'past_due', 'canceled', 'incomplete'), defaultValue: 'active' },
  currentPeriodStart: { type: DataTypes.DATE, allowNull: false },
  currentPeriodEnd: { type: DataTypes.DATE, allowNull: false },
  cancelAtPeriodEnd: { type: DataTypes.BOOLEAN, defaultValue: false },
  planType: { type: DataTypes.STRING, defaultValue: 'annual' },
}, { timestamps: true });

module.exports = Subscription;