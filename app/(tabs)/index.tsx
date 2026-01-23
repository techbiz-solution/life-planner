import { View, Text, StyleSheet } from 'react-native';

export default function Dashboard() {
    return (
        <View style={styles.container}>
            <Text style={styles.text}>Welcome to Life Planner!</Text>
            <Text style={styles.subtext}>Select a tab to get started.</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
    text: { fontSize: 24, fontWeight: 'bold' },
    subtext: { fontSize: 16, color: '#666', marginTop: 8 },
});
