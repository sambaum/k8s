const options = { paths: ['/usr/lib/scanservjs'] };
const Process = require(require.resolve('./server/classes/process', options));

// One folder per Paperless instance, mounted from <share>/P-Consume
const targets = ['Bills', 'Cbee', 'Household', 'Kids', 'Misc', 'Official'];

module.exports = {
  afterConfig(config) {
    config.previewResolution = 150;

    // "Scan to <target>" = the stock "PDF (JPG | high-quality)" pipeline plus an
    // automatic move into the Paperless folder. profiles.js selects these.
    targets.forEach(target => config.pipelines.push({
      extension: 'pdf',
      description: `Scan to ${target}`,
      commands: [
        'while read filename ; do convert -quality 92 $filename converted-$(date +%s.%N).jpg ; done && ls converted-*.jpg',
        'convert @- scan-0000.pdf',
        'ls scan-*.*'
      ],
      afterAction: `To Paperless: ${target}`
    }));
  },
  actions: targets.map(target => ({
    name: `To Paperless: ${target}`,
    async execute(fileInfo) {
      // paperless runs as uid/gid 1000
      return await Process.spawn(
        `chown 1000:1000 '${fileInfo.fullname}' && mv '${fileInfo.fullname}' '/consume/${target}/'`);
    }
  }))
};
