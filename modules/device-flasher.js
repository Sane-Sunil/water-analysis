// Device Flasher Module
// Purpose: ESP32 Firmware flashing and Device ID discovery via Web Serial

class DeviceFlasherModule {
    constructor() {
        this.transport = null;
        this.esploader = null;
    }

    async scanDeviceID(onLog, onFound) {
        let port, reader, writer, readableStreamClosed, writableStreamClosed;

        try {
            port = await navigator.serial.requestPort();
            await port.open({ baudRate: 115200 });

            writer = port.writable.getWriter();
            await writer.write(new TextEncoder().encode('\r\n'));
            writer.releaseLock();

            reader = port.readable.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            const timeout = setTimeout(() => {
                if (reader) reader.cancel();
            }, 5000);

            onLog('Scanning for ID...');

            while (true) {
                const { value, done } = await reader.read();
                if (done) break;

                const text = decoder.decode(value);
                buffer += text;
                onLog(text);

                // Look for ESP_ format
                const espMatch = buffer.match(/ESP_[A-F0-9]+/);
                if (espMatch) {
                    clearTimeout(timeout);
                    onFound(espMatch[0]);
                    break;
                }

                // Look for MAC format and convert
                const macMatch = buffer.match(/([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})/);
                if (macMatch) {
                    const cleanMac = macMatch[0].replace(/[:-]/g, '').toUpperCase();
                    clearTimeout(timeout);
                    onFound('ESP_' + cleanMac);
                    break;
                }
            }
        } catch (error) {
            console.error('Scan Error:', error);
            throw error;
        } finally {
            if (reader) {
                try {
                    await reader.cancel();
                    await reader.releaseLock();
                } catch (e) { }
            }
            if (port) {
                try { await port.close(); } catch (e) { }
            }
        }
    }

    async flashHelper(binaryUrl, progressCallback, statusCallback) {
        if (typeof esptooljs === 'undefined') {
            throw new Error('esptool-js library not loaded.');
        }

        try {
            statusCallback('Fetching helper firmware...');
            const response = await fetch(binaryUrl);
            if (!response.ok) throw new Error('Failed to download firmware binary.');
            const fileBuffer = await response.arrayBuffer();

            const device = await navigator.serial.requestPort({});
            this.transport = new esptooljs.Transport(device);
            this.esploader = new esptooljs.ESPLoader(this.transport, 115200, null);

            statusCallback('Syncing...');
            await this.esploader.main_fn();

            statusCallback('Erasing and Flashing...');
            const fileArray = new Uint8Array(fileBuffer);
            const fileData = [{ data: fileArray, address: 0x10000 }];

            await this.esploader.write_flash(
                fileData,
                "keep",
                undefined,
                "keep",
                "keep",
                (progress) => progressCallback(Math.round(progress))
            );

            statusCallback('Flash Successful! Resetting...');
            await this.esploader.hard_reset();

            await this.transport.disconnect();
            this.transport = null;
            this.esploader = null;

            return true;
        } catch (error) {
            if (this.transport) {
                try { await this.transport.disconnect(); } catch (e) { }
                this.transport = null;
            }
            throw error;
        }
    }
}

window.DeviceFlasherModule = DeviceFlasherModule;
