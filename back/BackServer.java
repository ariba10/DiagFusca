package back;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.HashSet;
import java.util.Set;
import java.util.TreeSet;
import java.util.LinkedHashMap;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

public class BackServer {
    private static final Pattern ID_PATTERN = Pattern.compile("[\\p{L}0-9_-]{1,80}");
    private static final Pattern ODOMETER_PATTERN = Pattern.compile("[0-9]{1,9}");
    private static final Pattern COST_PATTERN = Pattern.compile("[0-9]{1,8}(\\.[0-9]{1,2})?");
    private static final Set<String> STATUSES = new HashSet<String>(java.util.Arrays.asList("operational", "inspection", "failed"));

    public static void main(String[] args) throws IOException {
        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"));
        Path frontRoot = Paths.get("front").toAbsolutePath().normalize();
        if (!Files.isDirectory(frontRoot)) {
            throw new IOException("Pasta front não encontrada. Inicie o servidor na raiz do projeto.");
        }

        String dataFile = System.getenv().getOrDefault(
            "FUSCA_DATA_FILE",
            Paths.get("back", "data", "fusca-state.properties").toString()
        );
        StateStore store = new StateStore(Paths.get(dataFile));
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.createContext("/", exchange -> handle(exchange, frontRoot, store));
        server.setExecutor(Executors.newFixedThreadPool(8));
        server.start();
        System.out.println("Fusca 80 disponível em http://127.0.0.1:" + port);
        System.out.println("Dados persistidos em back/data/fusca-state.properties");
    }

    private static void handle(HttpExchange exchange, Path frontRoot, StateStore store) throws IOException {
        try {
            if (exchange.getRequestURI().getPath().startsWith("/api/")) {
                handleApi(exchange, store);
            } else {
                serveStatic(exchange, frontRoot);
            }
        } catch (IllegalArgumentException error) {
            sendText(exchange, 400, error.getMessage());
        } catch (IOException error) {
            sendText(exchange, 500, "Erro ao persistir ou carregar dados do Fusca 80.");
            System.err.println("Falha na requisição: " + error.getMessage());
        } finally {
            exchange.close();
        }
    }

    private static void handleApi(HttpExchange exchange, StateStore store) throws IOException {
        String method = exchange.getRequestMethod();
        String path = exchange.getRequestURI().getPath();
        if ("GET".equals(method) && "/api/state".equals(path)) {
            sendJson(exchange, 200, store.toJson());
            return;
        }
        if ("POST".equals(method) && "/api/odometer".equals(path)) {
            Map<String, String> values = parseForm(exchange);
            if (!values.containsKey("value")) throw new IllegalArgumentException("Campo obrigatório: value");
            store.setOdometer(values.get("value").trim());
            sendNoContent(exchange);
            return;
        }
        if ("POST".equals(method) && "/api/services".equals(path)) {
            store.saveService(parseForm(exchange));
            sendNoContent(exchange);
            return;
        }
        if ("POST".equals(method) && "/api/reminders".equals(path)) {
            store.saveReminder(parseForm(exchange));
            sendNoContent(exchange);
            return;
        }

        String[] segments = path.split("/");
        if (segments.length == 4 && "parts".equals(segments[2])) {
            String id = decodeSegment(segments[3]);
            if ("POST".equals(method)) {
                store.savePart(id, parseForm(exchange));
                sendNoContent(exchange);
                return;
            }
        }
        if (segments.length == 4 && "services".equals(segments[2])) {
            String id = decodeSegment(segments[3]);
            if ("DELETE".equals(method)) {
                store.deleteRecord("service", id);
                sendNoContent(exchange);
                return;
            }
        }
        if (segments.length == 4 && "reminders".equals(segments[2])) {
            String id = decodeSegment(segments[3]);
            if ("DELETE".equals(method)) {
                store.deleteRecord("reminder", id);
                sendNoContent(exchange);
                return;
            }
            if ("POST".equals(method)) {
                store.updateReminder(id, parseForm(exchange));
                sendNoContent(exchange);
                return;
            }
        }
        sendText(exchange, 404, "Rota da API não encontrada.");
    }

    private static void serveStatic(HttpExchange exchange, Path frontRoot) throws IOException {
        if (!"GET".equals(exchange.getRequestMethod()) && !"HEAD".equals(exchange.getRequestMethod())) {
            sendText(exchange, 405, "Método não permitido.");
            return;
        }
        String path = URLDecoder.decode(exchange.getRequestURI().getRawPath(), "UTF-8");
        String relative = "/".equals(path) ? "indexv3.html" : path.substring(1);
        Path file = frontRoot.resolve(relative).normalize();
        if (!file.startsWith(frontRoot)) {
            sendText(exchange, 403, "Caminho não permitido.");
            return;
        }
        if (!Files.isRegularFile(file)) {
            sendText(exchange, 404, "Arquivo não encontrado.");
            return;
        }

        byte[] content = Files.readAllBytes(file);
        exchange.getResponseHeaders().set("Content-Type", contentType(file));
        exchange.getResponseHeaders().set("Cache-Control", "no-cache");
        exchange.sendResponseHeaders(200, "HEAD".equals(exchange.getRequestMethod()) ? -1 : content.length);
        if (!"HEAD".equals(exchange.getRequestMethod())) {
            try (OutputStream output = exchange.getResponseBody()) {
                output.write(content);
            }
        }
    }

    private static String contentType(Path file) {
        String name = file.getFileName().toString().toLowerCase();
        if (name.endsWith(".html")) return "text/html; charset=UTF-8";
        if (name.endsWith(".css")) return "text/css; charset=UTF-8";
        if (name.endsWith(".js")) return "application/javascript; charset=UTF-8";
        if (name.endsWith(".svg")) return "image/svg+xml";
        return "application/octet-stream";
    }

    private static Map<String, String> parseForm(HttpExchange exchange) throws IOException {
        byte[] body;
        try (InputStream input = exchange.getRequestBody(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int read;
            while ((read = input.read(buffer)) != -1) {
                output.write(buffer, 0, read);
                if (output.size() > 32768) throw new IllegalArgumentException("Dados enviados excedem o limite permitido.");
            }
            body = output.toByteArray();
        }
        Map<String, String> values = new LinkedHashMap<>();
        String form = new String(body, StandardCharsets.UTF_8);
        if (form.isEmpty()) return values;
        for (String pair : form.split("&")) {
            String[] parts = pair.split("=", 2);
            String key = URLDecoder.decode(parts[0], "UTF-8");
            String value = parts.length > 1 ? URLDecoder.decode(parts[1], "UTF-8") : "";
            values.put(key, value);
        }
        return values;
    }

    private static String decodeSegment(String segment) throws IOException {
        return URLDecoder.decode(segment, "UTF-8");
    }

    private static String required(Map<String, String> values, String name) {
        String value = values.get(name);
        if (value == null || value.trim().isEmpty()) throw new IllegalArgumentException("Campo obrigatório: " + name);
        return value.trim();
    }

    private static void sendJson(HttpExchange exchange, int status, String body) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }

    private static void sendText(HttpExchange exchange, int status, String body) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", "text/plain; charset=UTF-8");
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }

    private static void sendNoContent(HttpExchange exchange) throws IOException {
        exchange.sendResponseHeaders(204, -1);
    }

    private static final class StateStore {
        private final Path file;
        private final Properties data = new Properties();

        StateStore(Path file) throws IOException {
            this.file = file.toAbsolutePath().normalize();
            if (Files.exists(this.file)) {
                try (InputStream input = Files.newInputStream(this.file)) {
                    data.load(input);
                }
            }
        }

        synchronized String toJson() {
            StringBuilder json = new StringBuilder("{\"parts\":{");
            List<String> partIds = idsFor("part", "status", "note", "reference", "quantity", "unitCost", "inventoryNote");
            for (int i = 0; i < partIds.size(); i++) {
                String id = partIds.get(i);
                if (i > 0) json.append(',');
                json.append(quote(id)).append(":{")
                    .append("\"status\":").append(quote(value("part", id, "status", "operational"))).append(',')
                    .append("\"note\":").append(quote(value("part", id, "note", ""))).append(',')
                    .append("\"reference\":").append(quote(value("part", id, "reference", ""))).append(',')
                    .append("\"quantity\":").append(quote(value("part", id, "quantity", ""))).append(',')
                    .append("\"unitCost\":").append(quote(value("part", id, "unitCost", ""))).append(',')
                    .append("\"inventoryNote\":").append(quote(value("part", id, "inventoryNote", ""))).append('}');
            }
            json.append("},\"services\":[");
            List<String> serviceIds = recordIds("service", "date");
            for (int i = 0; i < serviceIds.size(); i++) {
                String id = serviceIds.get(i);
                if (i > 0) json.append(',');
                json.append("{\"id\":").append(quote(id))
                    .append(",\"date\":").append(quote(value("service", id, "date", "")))
                    .append(",\"odometer\":").append(quote(value("service", id, "odometer", "")))
                    .append(",\"description\":").append(quote(value("service", id, "description", ""))).append('}');
            }
            json.append("],\"reminders\":[");
            List<String> reminderIds = recordIds("reminder", "title");
            for (int i = 0; i < reminderIds.size(); i++) {
                String id = reminderIds.get(i);
                if (i > 0) json.append(',');
                json.append("{\"id\":").append(quote(id))
                    .append(",\"title\":").append(quote(value("reminder", id, "title", "")))
                    .append(",\"partId\":").append(quote(value("reminder", id, "partId", "")))
                    .append(",\"dueDate\":").append(quote(value("reminder", id, "dueDate", "")))
                    .append(",\"dueOdometer\":").append(quote(value("reminder", id, "dueOdometer", "")))
                    .append(",\"done\":").append(Boolean.parseBoolean(value("reminder", id, "done", "false"))).append('}');
            }
            return json.append("],\"currentOdometer\":").append(quote(data.getProperty("odometer", ""))).append('}').toString();
        }

        synchronized void savePart(String id, Map<String, String> values) throws IOException {
            validateId(id);
            String status = values.getOrDefault("status", "operational");
            if (!STATUSES.contains(status)) throw new IllegalArgumentException("Estado de peça inválido.");
            String quantity = values.getOrDefault("quantity", "");
            if (!quantity.isEmpty() && !ODOMETER_PATTERN.matcher(quantity).matches()) {
                throw new IllegalArgumentException("Quantidade deve ser um número inteiro não negativo.");
            }
            String unitCost = values.getOrDefault("unitCost", "");
            if (!unitCost.isEmpty() && !COST_PATTERN.matcher(unitCost).matches()) {
                throw new IllegalArgumentException("Custo unitário inválido.");
            }
            set("part", id, "status", status);
            set("part", id, "note", limited(values.getOrDefault("note", ""), 1500, "observação"));
            set("part", id, "reference", limited(values.getOrDefault("reference", ""), 500, "referência"));
            set("part", id, "quantity", quantity);
            set("part", id, "unitCost", unitCost);
            set("part", id, "inventoryNote", limited(values.getOrDefault("inventoryNote", ""), 500, "observação do estoque"));
            persist();
        }

        synchronized void saveService(Map<String, String> values) throws IOException {
            String id = required(values, "id");
            validateId(id);
            String date = required(values, "date");
            validateDate(date, "data do serviço");
            String odometer = values.getOrDefault("odometer", "");
            validateOdometer(odometer);
            set("service", id, "date", date);
            set("service", id, "odometer", odometer);
            set("service", id, "description", limited(required(values, "description"), 1000, "descrição"));
            persist();
        }

        synchronized void saveReminder(Map<String, String> values) throws IOException {
            String id = required(values, "id");
            validateId(id);
            String title = limited(required(values, "title"), 250, "título");
            String partId = values.getOrDefault("partId", "");
            if (!partId.isEmpty()) validateId(partId);
            String dueDate = values.getOrDefault("dueDate", "");
            if (!dueDate.isEmpty()) validateDate(dueDate, "data do lembrete");
            String dueOdometer = values.getOrDefault("dueOdometer", "");
            validateOdometer(dueOdometer);
            set("reminder", id, "title", title);
            set("reminder", id, "partId", partId);
            set("reminder", id, "dueDate", dueDate);
            set("reminder", id, "dueOdometer", dueOdometer);
            set("reminder", id, "done", Boolean.parseBoolean(values.getOrDefault("done", "false")) ? "true" : "false");
            persist();
        }

        synchronized void updateReminder(String id, Map<String, String> values) throws IOException {
            validateId(id);
            if (!data.containsKey(key("reminder", id, "title"))) throw new IllegalArgumentException("Lembrete não encontrado.");
            values.put("id", id);
            if (!values.containsKey("title")) values.put("title", value("reminder", id, "title", ""));
            if (!values.containsKey("partId")) values.put("partId", value("reminder", id, "partId", ""));
            if (!values.containsKey("dueDate")) values.put("dueDate", value("reminder", id, "dueDate", ""));
            if (!values.containsKey("dueOdometer")) values.put("dueOdometer", value("reminder", id, "dueOdometer", ""));
            saveReminder(values);
        }

        synchronized void setOdometer(String value) throws IOException {
            validateOdometer(value);
            data.setProperty("odometer", value);
            persist();
        }

        synchronized void deleteRecord(String type, String id) throws IOException {
            validateId(id);
            String prefix = type + "." + id + ".";
            List<String> keys = new ArrayList<>();
            for (String key : data.stringPropertyNames()) if (key.startsWith(prefix)) keys.add(key);
            keys.forEach(data::remove);
            persist();
        }

        private List<String> idsFor(String type, String... fields) {
            Set<String> ids = new TreeSet<>();
            for (String field : fields) {
                String prefix = type + ".";
                String suffix = "." + field;
                for (String key : data.stringPropertyNames()) {
                    if (key.startsWith(prefix) && key.endsWith(suffix)) {
                        ids.add(key.substring(prefix.length(), key.length() - suffix.length()));
                    }
                }
            }
            return new ArrayList<>(ids);
        }

        private List<String> recordIds(String type, String marker) {
            return idsFor(type, marker);
        }

        private String value(String type, String id, String field, String fallback) {
            return data.getProperty(key(type, id, field), fallback);
        }

        private void set(String type, String id, String field, String value) {
            data.setProperty(key(type, id, field), value);
        }

        private String key(String type, String id, String field) {
            return type + "." + id + "." + field;
        }

        private void persist() throws IOException {
            Files.createDirectories(file.getParent());
            Path temporary = file.resolveSibling(file.getFileName().toString() + ".tmp");
            try (OutputStream output = Files.newOutputStream(temporary)) {
                data.store(output, "Fusca 80 - dados locais");
            }
            try {
                Files.move(temporary, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException error) {
                Files.move(temporary, file, StandardCopyOption.REPLACE_EXISTING);
            }
        }

        private static String limited(String value, int maxLength, String label) {
            if (value.length() > maxLength) throw new IllegalArgumentException("Campo " + label + " excede " + maxLength + " caracteres.");
            return value;
        }

        private static void validateId(String id) {
            if (!ID_PATTERN.matcher(id).matches()) throw new IllegalArgumentException("Identificador inválido.");
        }

        private static void validateOdometer(String value) {
            if (!value.isEmpty() && !ODOMETER_PATTERN.matcher(value).matches()) {
                throw new IllegalArgumentException("Quilometragem deve conter apenas números.");
            }
        }

        private static void validateDate(String value, String label) {
            try {
                LocalDate.parse(value);
            } catch (DateTimeParseException error) {
                throw new IllegalArgumentException("Data inválida para " + label + ".");
            }
        }

        private static String quote(String value) {
            StringBuilder result = new StringBuilder("\"");
            for (int i = 0; i < value.length(); i++) {
                char character = value.charAt(i);
                if (character == '\"' || character == '\\') result.append('\\').append(character);
                else if (character == '\n') result.append("\\n");
                else if (character == '\r') result.append("\\r");
                else if (character == '\t') result.append("\\t");
                else if (character < 0x20) result.append(String.format("\\u%04x", (int) character));
                else result.append(character);
            }
            return result.append('\"').toString();
        }
    }
}
