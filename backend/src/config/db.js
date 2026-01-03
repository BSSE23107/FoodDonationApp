import mysql from "mysql2/promise";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand
} from "@aws-sdk/lib-dynamodb";

let ec2Pool;
let ddbDoc;

const TABLE_NAME = "transactions";

export const createDB = async () => {

  // ===== EC2 MySQL (families, inventory) =====
  if (!ec2Pool) {
    ec2Pool = mysql.createPool({
      host: process.env.EC2_DB_HOST,
      user: process.env.EC2_DB_USER,
      password: process.env.EC2_DB_PASSWORD,
      database: process.env.EC2_DB_NAME,
      port: process.env.EC2_DB_PORT || 3306,
      connectionLimit: 10
    });

    await ec2Pool.query("SELECT 1");
    console.log("✅ EC2 MySQL connected");
  }

  // ===== DynamoDB (transactions) =====
  if (!ddbDoc) {
    const ddbClient = new DynamoDBClient({
      region: process.env.AWS_REGION
    });

    ddbDoc = DynamoDBDocumentClient.from(ddbClient);
    console.log("✅ DynamoDB connected");
  }

  /**
   * SMART DB PROXY
   * - transactions → DynamoDB
   * - everything else → EC2 MySQL
   */
  const smartDB = {

    async query(sql, params = []) {
      const lowerSQL = sql.toLowerCase();

      // ---------- TRANSACTIONS → DynamoDB ----------
      if (lowerSQL.includes("transactions")) {

        // INSERT INTO transactions
        if (lowerSQL.startsWith("insert")) {
          const item = {
            id: params[0],
            familyId: params[1],
            itemName: params[2],
            centerName: params[3],
            quantity: params[4],
            date: new Date().toISOString()
          };

          await ddbDoc.send(
            new PutCommand({
              TableName: TABLE_NAME,
              Item: item
            })
          );

          return [{ affectedRows: 1 }];
        }

        // SELECT * FROM transactions
        if (lowerSQL.startsWith("select")) {
          const result = await ddbDoc.send(
            new ScanCommand({ TableName: TABLE_NAME })
          );
          return [result.Items || []];
        }
      }

      // ---------- EVERYTHING ELSE → EC2 MySQL ----------
      return ec2Pool.query(sql, params);
    },

    async execute(sql, params) {
      // services may call execute(), so forward it
      return this.query(sql, params);
    },

    async getConnection() {
    return {
      query: (sql, params) => this.query(sql, params),
      execute: (sql, params) => this.execute(sql, params),
      release: () => {} // no-op (important)
    };
  }
  };

  return smartDB;
};
