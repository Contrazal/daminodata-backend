const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const bcrypt = require("bcryptjs");

const User = sequelize.define(
  "User",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    password: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    firstName: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    lastName: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    role: {
      type: DataTypes.ENUM("admin", "client", "trial"),
      defaultValue: "trial",
    },
    company: {
      type: DataTypes.STRING,
    },
    phone: {
      type: DataTypes.STRING,
    },
    subscriptionStatus: {
      type: DataTypes.ENUM("active", "expired", "trial", "pending"),
      defaultValue: "trial",
    },
    subscriptionEndDate: {
      type: DataTypes.DATE,
      defaultValue: () => new Date(+new Date() + 7 * 24 * 60 * 60 * 1000), // 7 jours
    },
    credits: {
      type: DataTypes.INTEGER,
      defaultValue: 100,
    },
    stripeCustomerId: {  // ⬅️ AJOUTER CETTE LIGNE
      type: DataTypes.STRING,
      allowNull: true,
    },
    consentData: {
      type: DataTypes.JSONB,
      defaultValue: {
        marketingEmails: false,
        dataProcessing: true,
        consentDate: new Date(),
      },
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
    updatedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    hooks: {
      beforeCreate: async (user) => {
        user.password = await bcrypt.hash(user.password, 10);
      },
      beforeUpdate: async (user) => {
        if (user.changed("password")) {
          user.password = await bcrypt.hash(user.password, 10);
        }
      },
    },
  },
);

User.prototype.validatePassword = async function (password) {
  return bcrypt.compare(password, this.password);
};

module.exports = User;