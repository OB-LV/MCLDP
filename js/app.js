/**
 * SwiftDispatch Entry Point (`js/app.js`)
 *
 * Bootstraps the strict MVC architecture:
 *   - Model      : ParcelStore + GoF Patterns (Factory Method, Decorator, State)
 *   - Views      : BookingView, TrackerView, DispatcherView
 *   - Controller : AppController
 */

import { ParcelStore } from './models/parcelStore.js';
import { BookingView } from './views/bookingView.js';
import { TrackerView } from './views/trackerView.js';
import { DispatcherView } from './views/dispatcherView.js';
import { AppController } from './controllers/appController.js';

document.addEventListener('DOMContentLoaded', () => {
  const controller = new AppController({
    store: new ParcelStore(),
    bookingView: new BookingView(),
    trackerView: new TrackerView(),
    dispatcherView: new DispatcherView(),
  });

  controller.init();
});
