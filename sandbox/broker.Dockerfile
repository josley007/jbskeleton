FROM node:22-alpine
RUN apk add --no-cache docker-cli
WORKDIR /srv
COPY broker.cjs .
CMD ["node","broker.cjs"]
