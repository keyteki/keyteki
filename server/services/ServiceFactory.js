const MessageService = require('./MessageService');
const CardService = require('./CardService');
const BannerService = require('./BannerService');
const ReportService = require('./ReportService');

const services = {};

module.exports = {
    messageService: () => {
        if (!services.messageService) {
            services.messageService = new MessageService();
        }

        return services.messageService;
    },
    cardService: (configService) => {
        if (!services.cardService) {
            services.cardService = new CardService(configService);
        }

        return services.cardService;
    },
    bannerService: () => {
        if (!services.bannerService) {
            services.bannerService = new BannerService();
        }

        return services.bannerService;
    },
    reportService: () => {
        if (!services.reportService) {
            services.reportService = new ReportService();
        }

        return services.reportService;
    }
};
