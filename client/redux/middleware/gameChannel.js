import { lobbyActions } from '../slices/lobbySlice';
import { captureCards } from '../../flip';
import { serverWait } from '../../Components/GameBoard/serverWait';
import {
    applyPredictions,
    predictionFor,
    predictions
} from '../../Components/GameBoard/predictions';

const promptMessages = ['cardClicked', 'drop'];

export const createGameChannel = ({ store, emit }) => {
    let gameState;
    // The card clicked last, while its click is unanswered: a second click on it would land on the board the
    // first one leaves behind
    let lastClick;

    const username = () => store.getState().account.user?.username;

    const publish = () =>
        store.dispatch(
            lobbyActions.messageReceived({
                message: 'gamestate',
                args: [applyPredictions(gameState, predictions.list(), username()), username()]
            })
        );

    return {
        send(message, args) {
            const shown = store.getState().lobby.currentGame;
            const prediction = [predictionFor(message, args, shown, store.getState().account.user)]
                .flat()
                .filter(Boolean);
            const selects = prediction.some((one) => one.kind === 'select');
            if (
                message === 'cardClicked' &&
                !selects &&
                lastClick?.uuid === args[0] &&
                lastClick.seq > serverWait.handledCount()
            ) {
                return;
            }

            // A game node without the count sends nothing when a message changes nothing, so it can't be waited on
            const quiet =
                !Number.isInteger(gameState?.handledMessages) ||
                (message === 'cardClicked' && prediction.length === 0);
            const seq = serverWait.sent(undefined, { quiet });
            if (message === 'cardClicked') {
                lastClick = { uuid: args[0], seq };
            }
            if (prediction.length > 0 && gameState) {
                predictions.add(seq, prediction);
                publish();
            }

            const promptId = gameState?.players?.[username()]?.promptId;
            emit(
                message,
                ...(promptMessages.includes(message) && promptId ? [...args, promptId] : args)
            );
        },
        receive(board) {
            gameState = board;
            // A game node without the count answers in order, so each state settles everything sent
            if (Number.isInteger(board?.handledMessages)) {
                serverWait.handled(board.handledMessages);
                predictions.handled(serverWait.handledCount());
            } else {
                serverWait.reset();
                predictions.reset();
            }
            captureCards();
            publish();
        },
        reset() {
            gameState = undefined;
            lastClick = undefined;
            serverWait.reset();
            predictions.reset();
        }
    };
};
