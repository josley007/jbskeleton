FROM node:20-alpine

# Create app directory
WORKDIR /app

COPY package.json .

RUN npm install --registry=https://registry.npmmirror.com

COPY . ./

EXPOSE 80

CMD ["npm", "run", "compose"]