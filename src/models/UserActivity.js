const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const UserActivity = sequelize.define(
  "UserActivity",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      references: {
        model: "Users",
        key: "id",
      },
    },
    activityType: {
      type: DataTypes.ENUM(
        "search",
        "view_company",
        "view_contact",
        "export",
        "login",
      ),
      allowNull: false,
    },
    details: {
      type: DataTypes.JSONB,
    },
    creditsUsed: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    timestamps: false,
  },
);

module.exports = UserActivity;
