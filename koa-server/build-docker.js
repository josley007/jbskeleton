const { execSync } = require('child_process');
const pkg = require('./package.json');

function getVersion() {
  return pkg.version;
}

function getDockerImageName() {
  return `${pkg.name}:${getVersion()}`;
}

function build() {
  const imageName = getDockerImageName();
  execSync(`docker build -t ${imageName} .`, { stdio: 'inherit' });
}

build();
