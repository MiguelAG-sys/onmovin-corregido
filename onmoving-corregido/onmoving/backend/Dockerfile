FROM node:20-alpine
RUN apk add --no-cache openssl
WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev
RUN npx prisma generate

COPY . .
ENV NODE_ENV=production
EXPOSE 3001
CMD ["npm", "start"]
